import pg from 'pg'
import { Kysely, PostgresDialect } from 'kysely'
import type { Database } from './schema.js'
import { config } from './config.js'

const { Pool } = pg
export const pool = new Pool({
  connectionString: config.DATABASE_URL,
  max: 1,
  idleTimeoutMillis: 10000,
  connectionTimeoutMillis: 3000,
  statement_timeout: 20000,
  query_timeout: 25000,
  application_name: 'stage-api',
})

export const db = new Kysely<Database>({
  dialect: new PostgresDialect({ pool }),
})
