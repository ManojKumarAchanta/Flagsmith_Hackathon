import { sql } from 'kysely'
import { config } from '../../config.js'
import { MS_PER_DAY } from '../../constants/ops.constants.js'
import { db } from '../../db.js'
import { syncAllFlagsmithIdentities } from './rollout.service.js'

/** Refreshes users' active status against the configured active window and syncs Flagsmith. */
export async function refreshActiveUsers(): Promise<Record<string, unknown>> {
  const cutoffDate = new Date(Date.now() - config.ACTIVE_WINDOW_DAYS * MS_PER_DAY)
  const updated = await db
    .updateTable('users')
    .set({
      is_active: sql<boolean>`COALESCE(last_login_at >= ${cutoffDate}, false)`,
    })
    .executeTakeFirst()

  const sync = await syncAllFlagsmithIdentities()
  return { updated: Number(updated.numUpdatedRows), flagsmithSync: sync }
}

/** Refreshes the materialized daily rail analytics view concurrently. */
export async function refreshAnalytics(): Promise<{ refreshed: boolean }> {
  await sql`REFRESH MATERIALIZED VIEW CONCURRENTLY analytics_daily_rail`.execute(db)
  return { refreshed: true }
}
