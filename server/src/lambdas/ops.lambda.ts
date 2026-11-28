import type { Handler } from 'aws-lambda'
import { opsHandler } from '../services/ops/index.js'
import type { OpsInput } from '../types/ops.types.js'

/** Background operations Lambda entrypoint (catalogue seeding, user onboarding, rollout, scoring). */
export const handler: Handler = async (event: unknown) => {
  return opsHandler(event as OpsInput)
}
