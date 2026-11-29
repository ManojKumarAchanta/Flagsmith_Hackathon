#!/usr/bin/env python3
"""
Parallel & staged runner for the Stage/ZUVIRA Ops Lambda (`stage-streaming-dev-ops`).

Execution phases:
  Phase 1 (parallel): seed_catalogue, onboard_users
  Phase 2 (serial):   rollout
  Phase 3 (parallel): recompute_scores, refresh_analytics
"""

from __future__ import annotations

import argparse
import json
import os
import sys
import time
from concurrent.futures import ThreadPoolExecutor, as_completed
from typing import Any

DEFAULT_JOB_IDS = {
    "seed_catalogue": "00000000-0000-4000-8000-000000000101",
    "onboard_users": "00000000-0000-4000-8000-000000000102",
    "rollout": "00000000-0000-4000-8000-000000000103",
    "recompute_scores": "00000000-0000-4000-8000-000000000104",
    "refresh_analytics": "00000000-0000-4000-8000-000000000105",
    "flagsmith_sync": "00000000-0000-4000-8000-000000000106",
}


def make_lambda_client(region: str):
    import boto3  # type: ignore
    from botocore.config import Config  # type: ignore

    return boto3.client(
        "lambda",
        region_name=region,
        config=Config(read_timeout=900, connect_timeout=15, retries={"max_attempts": 1}),
    )


def invoke_task(
    client: Any,
    function_name: str,
    task: str,
    payload: dict[str, Any],
    async_invoke: bool = False,
) -> dict[str, Any]:
    job_id = DEFAULT_JOB_IDS[task]
    request_body = json.dumps({"jobId": job_id, "task": task, "payload": payload}).encode("utf-8")
    invocation_type = "Event" if async_invoke else "RequestResponse"

    started = time.monotonic()
    print(f"[start] {task} (mode={invocation_type}) payload={json.dumps(payload)}")
    response = client.invoke(
        FunctionName=function_name,
        InvocationType=invocation_type,
        Payload=request_body,
    )
    elapsed = time.monotonic() - started

    if async_invoke:
        status_code = response.get("StatusCode")
        print(f"[queued] {task} -> HTTP {status_code} ({elapsed:.2f}s)")
        return {"task": task, "status": "queued", "httpStatus": status_code}

    raw_payload = response["Payload"].read().decode("utf-8")
    if response.get("FunctionError"):
        raise RuntimeError(f"Ops task '{task}' failed ({elapsed:.2f}s): {raw_payload}")

    parsed = json.loads(raw_payload) if raw_payload else {}
    print(f"[done] {task} ({elapsed:.2f}s) -> {raw_payload}")
    return parsed


def run_parallel_tasks(
    client: Any,
    function_name: str,
    tasks: list[tuple[str, dict[str, Any]]],
    async_invoke: bool,
) -> None:
    if not tasks:
        return
    if len(tasks) == 1:
        task, payload = tasks[0]
        invoke_task(client, function_name, task, payload, async_invoke)
        return

    with ThreadPoolExecutor(max_workers=len(tasks)) as pool:
        futures = {
            pool.submit(invoke_task, client, function_name, task, payload, async_invoke): task
            for task, payload in tasks
        }
        for future in as_completed(futures):
            future.result()


def main() -> int:
    parser = argparse.ArgumentParser(description="Invoke ZUVIRA ops Lambda tasks in staged parallel batches.")
    parser.add_argument("--function-name", default="stage-streaming-dev-ops")
    parser.add_argument("--region", default=os.environ.get("AWS_REGION", "ap-southeast-2"))
    parser.add_argument("--seed-catalogue", action="store_true")
    parser.add_argument("--onboard-users", action="store_true")
    parser.add_argument("--flush-users", action="store_true")
    parser.add_argument("--total-users", type=int, default=6000)
    parser.add_argument("--active-users", type=int, default=4000)
    parser.add_argument("--seed", type=int, default=2026)
    parser.add_argument("--run-rollout", action="store_true")
    parser.add_argument("--treatment-pct", type=float, default=10)
    parser.add_argument("--control-pct", type=float, default=10)
    parser.add_argument("--recompute-scores", action="store_true")
    parser.add_argument("--async", dest="async_invoke", action="store_true")
    args = parser.parse_args()

    client = make_lambda_client(args.region)

    phase_one: list[tuple[str, dict[str, Any]]] = []
    if args.seed_catalogue:
        phase_one.append(("seed_catalogue", {}))
    if args.onboard_users:
        phase_one.append((
            "onboard_users",
            {
                "total": args.total_users,
                "active": args.active_users,
                "seed": args.seed,
                "flush": args.flush_users,
            },
        ))
    run_parallel_tasks(client, args.function_name, phase_one, False)

    if args.run_rollout:
        invoke_task(
            client,
            args.function_name,
            "rollout",
            {
                "base": "total",
                "treatmentPct": args.treatment_pct,
                "controlPct": args.control_pct,
                "skipFlagsmithSync": args.async_invoke,
            },
            False,
        )

    phase_three: list[tuple[str, dict[str, Any]]] = []
    if args.async_invoke and args.run_rollout:
        phase_three.append(("flagsmith_sync", {}))
    if args.recompute_scores:
        phase_three.append(("recompute_scores", {}))
        phase_three.append(("refresh_analytics", {}))
    run_parallel_tasks(client, args.function_name, phase_three, args.async_invoke)

    return 0


if __name__ == "__main__":
    try:
        raise SystemExit(main())
    except Exception as exc:
        print(f"Error: {exc}", file=sys.stderr)
        raise SystemExit(1)
