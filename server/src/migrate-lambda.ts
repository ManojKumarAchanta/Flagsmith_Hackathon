import type { Handler } from 'aws-lambda'
import { Client } from 'pg'
import { config } from './config.js'
import initialSchema from '../sql/001_initial_schema.sql'
import { pool } from './db.js'

export const handler: Handler = async () => {
  const adminDatabaseUrl = new URL(config.DATABASE_URL)
  adminDatabaseUrl.pathname = '/postgres'
  const adminClient = new Client({ connectionString: adminDatabaseUrl.toString() })
  await adminClient.connect()
  try {
    const flagsmithDatabase = await adminClient.query(
      'SELECT 1 FROM pg_database WHERE datname = $1',
      ['flagsmith'],
    )
    if (!flagsmithDatabase.rowCount) await adminClient.query('CREATE DATABASE flagsmith')
  } finally {
    await adminClient.end()
  }

  const connection = await pool.connect()
  try {
    await connection.query('CREATE TABLE IF NOT EXISTS app_schema_migrations (version text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())')
    const alreadyApplied = await connection.query(
      'SELECT 1 FROM app_schema_migrations WHERE version = $1',
      ['001_initial_schema'],
    )
    if (alreadyApplied.rowCount) return { status: 'up-to-date' }
    await connection.query('BEGIN')
    try {
      await connection.query(initialSchema)
      await connection.query('INSERT INTO app_schema_migrations(version) VALUES ($1)', ['001_initial_schema'])
      await connection.query('COMMIT')
    } catch (error) {
      await connection.query('ROLLBACK')
      throw error
    }
    return { status: 'migrated', version: '001_initial_schema' }
  } finally {
    connection.release()
  }
}
