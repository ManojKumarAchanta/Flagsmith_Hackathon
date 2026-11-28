import type { CountryLocale, OpsTask } from '../types/ops.types.js'

export const OPS_TASKS: readonly OpsTask[] = [
  'seed_catalogue',
  'onboard_users',
  'rollout',
  'flagsmith_sync',
  'recompute_scores',
  'refresh_active',
  'refresh_analytics',
] as const

export const USER_COUNTRIES: readonly CountryLocale[] = [
  { country: 'India', region: 'IN', language: 'hi-IN' },
  { country: 'United States', region: 'US', language: 'en-US' },
  { country: 'South Korea', region: 'KR', language: 'ko-KR' },
  { country: 'Japan', region: 'JP', language: 'ja-JP' },
  { country: 'France', region: 'FR', language: 'fr-FR' },
  { country: 'Spain', region: 'ES', language: 'es-ES' },
  { country: 'Brazil', region: 'BR', language: 'pt-BR' },
  { country: 'Mexico', region: 'MX', language: 'es-MX' },
] as const

export const DEVICE_TYPES = ['mobile', 'tablet', 'desktop'] as const

export const CATALOGUE_SEED_BATCH_SIZE = 500

export const ONBOARD_DEFAULTS = {
  TOTAL_USERS: 6000,
  ACTIVE_USERS: 4000,
  SEED: 2026,
  INACTIVE_MAX_DAYS: 365,
  BATCH_SIZE: 500,
} as const

export const ROLLOUT_DEFAULTS = {
  BASE: 'total',
  TREATMENT_PCT: 10,
  CONTROL_PCT: 10,
  AUDIT_ACTOR: 'ops-rollout',
  UPDATE_BATCH_SIZE: 500,
} as const

export const SCORING_BATCH_SIZE = 25

export const FLAGSMITH_SYNC_CONFIG = {
  MAX_CONCURRENCY: 20,
  MAX_RETRIES: 3,
  BASE_BACKOFF_MS: 200,
  JITTER_MAX_MS: 100,
} as const

export const MS_PER_DAY = 86_400_000
