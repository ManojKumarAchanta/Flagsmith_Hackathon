import { randomInt } from 'node:crypto'
import { config } from '../../config.js'
import { FLAGSMITH_SYNC_CONFIG, ROLLOUT_DEFAULTS } from '../../constants/ops.constants.js'
import { db } from '../../db.js'
import { syncFlagsmithIdentity } from '../../flagsmith.js'
import { assignSegments } from '../../rollout.js'
import type { FlagsmithSyncSummary, RolloutPayload } from '../../types/ops.types.js'

/** Synchronizes all user identities and traits to Flagsmith with bounded concurrency and retries. */
export async function syncAllFlagsmithIdentities(): Promise<FlagsmithSyncSummary> {
  if (!config.FLAGSMITH_ENVIRONMENT_KEY) {
    return { total: 0, succeeded: 0, failed: 0, skipped: true }
  }

  const users = await db.selectFrom('users').selectAll().execute()
  let next = 0
  let succeeded = 0
  let failed = 0

  const workerCount = Math.min(FLAGSMITH_SYNC_CONFIG.MAX_CONCURRENCY, users.length)
  const workers = Array.from({ length: workerCount }, async () => {
    while (next < users.length) {
      const user = users[next++]
      if (!user) continue

      for (let attempt = 0; attempt < FLAGSMITH_SYNC_CONFIG.MAX_RETRIES; attempt += 1) {
        try {
          await syncFlagsmithIdentity({
            userId: user.external_id,
            segment: user.segment,
            country: user.country,
            region: user.region,
            lastLogin: user.last_login_at?.toISOString() ?? null,
            isActive: user.is_active,
            genrePreference: user.genre_preference,
          })
          succeeded += 1
          break
        } catch (error) {
          if (attempt === FLAGSMITH_SYNC_CONFIG.MAX_RETRIES - 1) {
            failed += 1
            console.error(
              JSON.stringify({
                event: 'flagsmith_sync_failed',
                error: error instanceof Error ? error.message : 'unknown',
              }),
            )
          } else {
            const delayMs =
              FLAGSMITH_SYNC_CONFIG.BASE_BACKOFF_MS * 2 ** attempt +
              randomInt(FLAGSMITH_SYNC_CONFIG.JITTER_MAX_MS)
            await new Promise((resolve) => setTimeout(resolve, delayMs))
          }
        }
      }
    }
  })

  await Promise.all(workers)
  return { total: users.length, succeeded, failed }
}

/** Assigns experiment cohorts deterministically and syncs updated segments to Flagsmith. */
export async function rollout(
  payload: RolloutPayload | Record<string, unknown>,
): Promise<Record<string, unknown>> {
  const base = payload.base === 'active' ? 'active' : ROLLOUT_DEFAULTS.BASE
  const treatmentPct = Number(payload.treatmentPct ?? ROLLOUT_DEFAULTS.TREATMENT_PCT)
  const controlPct = Number(payload.controlPct ?? ROLLOUT_DEFAULTS.CONTROL_PCT)

  if (treatmentPct < 0 || controlPct < 0 || treatmentPct + controlPct > 100) {
    throw new Error('Invalid rollout percentages')
  }

  const [users, total] = await Promise.all([
    db.selectFrom('users').select(['id', 'bucket']).where('is_active', '=', true).execute(),
    db.selectFrom('users').select(({ fn }) => fn.countAll<number>().as('count')).executeTakeFirstOrThrow(),
  ])

  const basis = base === 'total' ? Number(total.count) : users.length
  const targetTreatment = Math.floor((basis * treatmentPct) / 100)
  const targetControl = Math.floor((basis * controlPct) / 100)
  const assignments = assignSegments(users, targetTreatment, targetControl)

  const treatmentCount = [...assignments.values()].filter((segment) => segment === 'treatment').length
  const controlCount = [...assignments.values()].filter((segment) => segment === 'control').length
  const outsideCount = Number(total.count) - (treatmentCount + controlCount)

  if (payload.dryRun === true) {
    return { treatment: treatmentCount, control: controlCount, outside: outsideCount, dryRun: true }
  }

  await db.transaction().execute(async (trx) => {
    const treatmentIds = [...assignments].filter(([, segment]) => segment === 'treatment').map(([id]) => id)
    const controlIds = [...assignments].filter(([, segment]) => segment === 'control').map(([id]) => id)
    const outsideIds = [...assignments].filter(([, segment]) => segment === 'outside').map(([id]) => id)

    for (const [ids, segment] of [
      [treatmentIds, 'treatment'],
      [controlIds, 'control'],
      [outsideIds, 'outside'],
    ] as const) {
      for (let index = 0; index < ids.length; index += ROLLOUT_DEFAULTS.UPDATE_BATCH_SIZE) {
        const batch = ids.slice(index, index + ROLLOUT_DEFAULTS.UPDATE_BATCH_SIZE)
        await trx
          .updateTable('users')
          .set({ segment, segment_assigned_at: new Date() })
          .where('id', 'in', batch)
          .execute()
      }
    }

    await trx
      .updateTable('users')
      .set({ segment: 'outside', segment_assigned_at: new Date() })
      .where('is_active', '=', false)
      .execute()

    await trx
      .insertInto('experiment_config_audit')
      .values({
        actor: ROLLOUT_DEFAULTS.AUDIT_ACTOR,
        old_config: {},
        new_config: { base, treatmentPct, controlPct, treatmentCount, controlCount },
      })
      .execute()
  })

  const skipFlagsmithSync = (payload as Record<string, unknown>).skipFlagsmithSync === true
  const sync = skipFlagsmithSync
    ? { total: 0, succeeded: 0, failed: 0, skipped: true }
    : await syncAllFlagsmithIdentities()
  return { treatment: treatmentCount, control: controlCount, outside: outsideCount, flagsmithSync: sync }
}
