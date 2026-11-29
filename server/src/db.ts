import pg from 'pg'
import { Kysely, PostgresDialect } from 'kysely'
import type { Database } from './schema.js'
import { config } from './config.js'

const { Pool } = pg
export const pool = new Pool({
  connectionString: config.DATABASE_URL,
  max: 2,
  idleTimeoutMillis: 10000,
  connectionTimeoutMillis: 15000,
  keepAlive: true,
  statement_timeout: config.DB_STATEMENT_TIMEOUT_MS,
  query_timeout: config.DB_QUERY_TIMEOUT_MS,
  application_name: 'stage-api',
})

export const db = new Kysely<Database>({
  dialect: new PostgresDialect({ pool }),
})
