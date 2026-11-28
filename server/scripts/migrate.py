#!/usr/bin/env python3
"""
Standalone batched database migration runner.

Supports two execution modes:
  1. direct  - Connects directly to PostgreSQL (local dev or inside-VPC host) and
               runs each pending SQL file from server/sql/ in statement batches.
  2. lambda  - Invokes the AWS migrate Lambda asynchronously (Event) or with an
               extended 900s read timeout so it never hits the 60s CLI socket limit.
"""

from __future__ import annotations

import argparse
import json
import os
import sys
from pathlib import Path
from urllib.parse import urlparse, urlunparse

SQL_DIR = Path(__file__).resolve().parent.parent / "sql"
MIGRATIONS_TABLE = "app_schema_migrations"
FLAGSMITH_DB_NAME = "flagsmith"
ADMIN_DB_NAME = "postgres"
DEFAULT_BATCH_SIZE = 10


def split_sql_statements(sql_text: str) -> list[str]:
    """Splits a SQL file into individual statements, ignoring empty/comment-only chunks."""
    statements: list[str] = []
    current: list[str] = []
    in_single_quote = False
    in_dollar_quote = False

    i = 0
    length = len(sql_text)
    while i < length:
        ch = sql_text[i]
        nxt = sql_text[i + 1] if i + 1 < length else ""

        if not in_single_quote and not in_dollar_quote and ch == "-" and nxt == "-":
            while i < length and sql_text[i] != "\n":
                i += 1
            continue

        if ch == "$" and nxt == "$" and not in_single_quote:
            in_dollar_quote = not in_dollar_quote
            current.append("$$")
            i += 2
            continue

        if ch == "'" and not in_dollar_quote:
            in_single_quote = not in_single_quote
            current.append(ch)
            i += 1
            continue

        if ch == ";" and not in_single_quote and not in_dollar_quote:
            stmt = "".join(current).strip()
            if stmt:
                statements.append(stmt)
            current = []
            i += 1
            continue

        current.append(ch)
        i += 1

    trailing = "".join(current).strip()
    if trailing:
        statements.append(trailing)
    return statements


def connect_pg(database_url: str):
    """Connects using psycopg (v3) or psycopg2, whichever is installed."""
    try:
        import psycopg  # type: ignore

        return psycopg.connect(database_url)
    except ImportError:
        try:
            import psycopg2  # type: ignore

            return psycopg2.connect(database_url)
        except ImportError as exc:
            raise RuntimeError(
                "Install 'psycopg[binary]' or 'psycopg2-binary' to run direct migrations: "
                "pip install 'psycopg[binary]'"
            ) from exc


def ensure_flagsmith_database(database_url: str) -> None:
    parsed = urlparse(database_url)
    admin_url = urlunparse(parsed._replace(path=f"/{ADMIN_DB_NAME}"))
    conn = connect_pg(admin_url)
    try:
        conn.autocommit = True
        with conn.cursor() as cur:
            cur.execute("SELECT 1 FROM pg_database WHERE datname = %s", (FLAGSMITH_DB_NAME,))
            if cur.fetchone() is None:
                cur.execute(f"CREATE DATABASE {FLAGSMITH_DB_NAME}")
                print(f"Created database '{FLAGSMITH_DB_NAME}'.")
    finally:
        conn.close()


def run_direct_migrations(database_url: str, batch_size: int, lock_timeout_ms: int) -> None:
    ensure_flagsmith_database(database_url)
    sql_files = sorted(SQL_DIR.glob("*.sql"))
    if not sql_files:
        print(f"No SQL migration files found in {SQL_DIR}")
        return

    conn = connect_pg(database_url)
    try:
        with conn.cursor() as cur:
            cur.execute(
                f"CREATE TABLE IF NOT EXISTS {MIGRATIONS_TABLE} "
                "(version text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())"
            )
        conn.commit()

        for sql_file in sql_files:
            version = sql_file.stem
            with conn.cursor() as cur:
                cur.execute(f"SELECT 1 FROM {MIGRATIONS_TABLE} WHERE version = %s", (version,))
                if cur.fetchone() is not None:
                    print(f"[skip] {version} already applied")
                    continue

            statements = split_sql_statements(sql_file.read_text(encoding="utf-8"))
            print(f"[apply] {version} ({len(statements)} statements, batch size {batch_size})")

            with conn.cursor() as cur:
                cur.execute(f"SET LOCAL lock_timeout = '{lock_timeout_ms}ms'")
                cur.execute("SET LOCAL statement_timeout = '300000ms'")
                for start in range(0, len(statements), batch_size):
                    batch = statements[start : start + batch_size]
                    for stmt in batch:
                        cur.execute(stmt)
                    print(f"  executed {min(start + batch_size, len(statements))}/{len(statements)}")
                cur.execute(f"INSERT INTO {MIGRATIONS_TABLE}(version) VALUES (%s)", (version,))
            conn.commit()
            print(f"[done] {version}")
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


def run_lambda_migration(function_name: str, region: str, async_invoke: bool) -> None:
    import boto3  # type: ignore
    from botocore.config import Config  # type: ignore

    client = boto3.client(
        "lambda",
        region_name=region,
        config=Config(read_timeout=900, connect_timeout=15, retries={"max_attempts": 1}),
    )
    invocation_type = "Event" if async_invoke else "RequestResponse"
    response = client.invoke(
        FunctionName=function_name,
        InvocationType=invocation_type,
        Payload=b"{}",
    )
    status_code = response.get("StatusCode")
    if async_invoke:
        print(f"Triggered '{function_name}' asynchronously (HTTP {status_code}). Check CloudWatch logs for completion.")
        return

    payload = response["Payload"].read().decode("utf-8")
    print(f"Lambda response (HTTP {status_code}): {payload}")
    if response.get("FunctionError"):
        raise RuntimeError(f"Migration Lambda failed: {payload}")


def main() -> int:
    parser = argparse.ArgumentParser(description="Run Stage database migrations cleanly.")
    parser.add_argument("--mode", choices=["direct", "lambda"], default="direct")
    parser.add_argument("--database-url", default=os.environ.get("DATABASE_URL", ""))
    parser.add_argument("--batch-size", type=int, default=DEFAULT_BATCH_SIZE)
    parser.add_argument("--lock-timeout-ms", type=int, default=15000)
    parser.add_argument("--function-name", default="stage-streaming-dev-migrate")
    parser.add_argument("--region", default=os.environ.get("AWS_REGION", "ap-southeast-2"))
    parser.add_argument("--async", dest="async_invoke", action="store_true")
    args = parser.parse_args()

    if args.mode == "direct":
        if not args.database_url:
            print("Error: --database-url or DATABASE_URL env var is required for direct mode.", file=sys.stderr)
            return 1
        run_direct_migrations(args.database_url, args.batch_size, args.lock_timeout_ms)
        return 0

    run_lambda_migration(args.function_name, args.region, args.async_invoke)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
