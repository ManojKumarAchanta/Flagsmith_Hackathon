import { z } from 'zod'

export type OpsTask =
  | 'seed_catalogue'
  | 'onboard_users'
  | 'rollout'
  | 'flagsmith_sync'
  | 'recompute_scores'
  | 'refresh_active'
  | 'refresh_analytics'

export interface OpsInput {
  jobId: string
  task: OpsTask
  payload: Record<string, unknown>
}

export interface CountryLocale {
  country: string
  region: string
  language: string
}

export interface OnboardUsersPayload {
  total?: number
  active?: number
  seed?: number
  activeWindowDays?: number
  flush?: boolean
}

export interface RolloutPayload {
  base?: 'active' | 'total'
  treatmentPct?: number
  controlPct?: number
  dryRun?: boolean
}

export interface FlagsmithSyncSummary {
  total: number
  succeeded: number
  failed: number
  skipped?: boolean
}

export const personalizationSettingsSchema = z.object({
  weights: z.record(z.string(), z.number()),
  halfLifeDays: z.number().positive(),
  minVoteCount: z.number().int().nonnegative(),
  minRating: z.number().min(0).max(10),
  popularityWeight: z.number(),
  ratingWeight: z.number(),
  genreWeight: z.number(),
  countryWeight: z.number(),
  repeatClickPenalty: z.number().nonnegative(),
})

export type PersonalizationSettings = z.infer<typeof personalizationSettingsSchema>
