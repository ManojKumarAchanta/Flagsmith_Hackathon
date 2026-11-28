import { db } from '../../db.js'
import type { OpsInput } from '../../types/ops.types.js'
import { refreshActiveUsers, refreshAnalytics } from './maintenance.service.js'
import { rollout, syncAllFlagsmithIdentities } from './rollout.service.js'
import { recomputeScores } from './scoring.service.js'
import { onboardUsers, seedCatalogue } from './seed.service.js'

/** Executes a tracked background ops job and updates its status in the jobs table. */
export async function runOpsJob(input: OpsInput): Promise<Record<string, unknown>> {
  await db
    .updateTable('jobs')
    .set({ status: 'running', updated_at: new Date() })
    .where('id', '=', input.jobId)
    .execute()

  try {
    let result: Record<string, unknown>
    switch (input.task) {
      case 'seed_catalogue':
        result = await seedCatalogue()
        break
      case 'onboard_users':
        result = await onboardUsers(input.payload)
        break
      case 'rollout':
        result = await rollout(input.payload)
        break
      case 'flagsmith_sync':
        result = (await syncAllFlagsmithIdentities()) as unknown as Record<string, unknown>
        break
      case 'recompute_scores':
        result = await recomputeScores()
        break
      case 'refresh_active':
        result = await refreshActiveUsers()
        break
      case 'refresh_analytics':
        result = await refreshAnalytics()
        break
    }

    await db
      .updateTable('jobs')
      .set({ status: 'completed', result, updated_at: new Date() })
      .where('id', '=', input.jobId)
      .execute()

    return result
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown job error'
    await db
      .updateTable('jobs')
      .set({ status: 'failed', error: message, updated_at: new Date() })
      .where('id', '=', input.jobId)
      .execute()
    throw error
  }
}

export async function opsHandler(event: OpsInput): Promise<Record<string, unknown>> {
  return runOpsJob(event)
}
