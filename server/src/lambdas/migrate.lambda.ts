import type { Handler } from 'aws-lambda'
import { Client } from 'pg'
import initialSchema from '../../sql/001_initial_schema.sql'
import { config } from '../config.js'
import {
  ADMIN_DB_NAME,
  FLAGSMITH_DB_NAME,
  INITIAL_SCHEMA_VERSION,
  MIGRATIONS_TABLE,
} from '../constants/database.constants.js'
import { pool } from '../db.js'
import type { MigrationResult } from '../types/lambda.types.js'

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
    const alreadyApplied = await connection.query(
      `SELECT 1 FROM ${MIGRATIONS_TABLE} WHERE version = $1`,
      [INITIAL_SCHEMA_VERSION],
    )
    if (alreadyApplied.rowCount) {
      return { status: 'up-to-date' }
    }

    await connection.query('BEGIN')
    try {
      await connection.query(initialSchema)
      await connection.query(
        `INSERT INTO ${MIGRATIONS_TABLE}(version) VALUES ($1)`,
        [INITIAL_SCHEMA_VERSION],
      )
      await connection.query('COMMIT')
    } catch (error) {
      await connection.query('ROLLBACK')
      throw error
    }

    return { status: 'migrated', version: INITIAL_SCHEMA_VERSION }
  } finally {
    connection.release()
  }
}
