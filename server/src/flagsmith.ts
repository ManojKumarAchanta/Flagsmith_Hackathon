import { Flagsmith } from '@flagsmith/nodejs'
import type { Segment } from './schema.js'
import { config } from './config.js'

const client = config.FLAGSMITH_ENVIRONMENT_KEY
  ? new Flagsmith({
      environmentKey: config.FLAGSMITH_ENVIRONMENT_KEY,
      apiUrl: config.FLAGSMITH_API_URL,
      retries: 2,
      requestTimeoutSeconds: 3,
      enableAnalytics: true,
    })
  : null

export interface FlagsmithIdentity {
  userId: string
  segment: Segment
  country: string
  region: string
  lastLogin: string | null
  isActive: boolean
  genrePreference: string[]
}

export async function syncFlagsmithIdentity(
  identity: FlagsmithIdentity,
  options: { includeSegmentTrait?: boolean } = {},
): Promise<Segment | null> {
  if (!client) return null
  const traits: Record<string, string | number | boolean> = {
    country: identity.country,
    region: identity.region,
    lastLogin: identity.lastLogin ?? '',
    isActive: identity.isActive,
    genrePreference: JSON.stringify(identity.genrePreference),
  }
  if (options.includeSegmentTrait !== false) {
    traits.segment = identity.segment
  }
  const flags = await client.getIdentityFlags(identity.userId, traits)
  if (!flags.isFeatureEnabled('dynamic_rails_experiment')) {
    return 'outside'
  }
  const value = flags.getFeatureValue('dynamic_rails_experiment')
  if (value === 'treatment' || value === 'control' || value === 'outside') {
    return value
  }
  return null
}

export async function checkFlagsmith(): Promise<'ok' | 'not_configured'> {
  if (!client) return 'not_configured'
  await client.getEnvironmentFlags()
  return 'ok'
}
