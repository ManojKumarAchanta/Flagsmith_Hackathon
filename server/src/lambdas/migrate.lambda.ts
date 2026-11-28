import type { Handler } from 'aws-lambda'
import { Client } from 'pg'
import initialSchema from '../../sql/001_initial_schema.sql'
import userPasswordsMigration from '../../sql/002_user_passwords.sql'
import { config } from '../config.js'
import {
  ADMIN_DB_NAME,
  FLAGSMITH_DB_NAME,
  INITIAL_SCHEMA_VERSION,
  MIGRATIONS_TABLE,
  USER_PASSWORDS_VERSION,
} from '../constants/database.constants.js'
import { pool } from '../db.js'
import type { MigrationResult } from '../types/lambda.types.js'

const MIGRATIONS = [
  { version: INITIAL_SCHEMA_VERSION, sql: initialSchema },
  { version: USER_PASSWORDS_VERSION, sql: userPasswordsMigration },
] as const

/** Ensures the Flagsmith database exists on the shared PostgreSQL instance. */
async function ensureFlagsmithDatabase(): Promise<void> {
  const adminDatabaseUrl = new URL(config.DATABASE_URL)
  adminDatabaseUrl.pathname = `/${ADMIN_DB_NAME}`

  const adminClient = new Client({ connectionString: adminDatabaseUrl.toString() })
  await adminClient.connect()
  try {
    const existing = await adminClient.query(
      'SELECT 1 FROM pg_database WHERE datname = $1',
      [FLAGSMITH_DB_NAME],
    )
    if (!existing.rowCount) {
      await adminClient.query(`CREATE DATABASE ${FLAGSMITH_DB_NAME}`)
    }
  } finally {
    await adminClient.end()
  }
}

/** Database migration Lambda entrypoint. */
export const handler: Handler<unknown, MigrationResult> = async () => {
  await ensureFlagsmithDatabase()

  const connection = await pool.connect()
  try {
    await connection.query(
      `CREATE TABLE IF NOT EXISTS ${MIGRATIONS_TABLE} (version text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())`,
    )

    let latestApplied: string | undefined
    for (const migration of MIGRATIONS) {
      const alreadyApplied = await connection.query(
        `SELECT 1 FROM ${MIGRATIONS_TABLE} WHERE version = $1`,
        [migration.version],
      )
      if (alreadyApplied.rowCount) continue

      await connection.query('BEGIN')
      try {
        await connection.query("SET LOCAL statement_timeout = '300000'")
        await connection.query(migration.sql)
        await connection.query(
          `INSERT INTO ${MIGRATIONS_TABLE}(version) VALUES ($1)`,
          [migration.version],
        )
        await connection.query('COMMIT')
        latestApplied = migration.version
      } catch (error) {
        await connection.query('ROLLBACK')
        throw error
      }
    }

    if (!latestApplied) {
      return { status: 'up-to-date' }
    }
    return { status: 'migrated', version: latestApplied }
  } finally {
    connection.release()
  }
}
