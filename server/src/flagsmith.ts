import { Flagsmith } from '@flagsmith/nodejs'
import type { Segment } from './schema.js'
import { config } from './config.js'

const client = config.FLAGSMITH_ENVIRONMENT_KEY
  ? new Flagsmith({
      environmentKey: config.FLAGSMITH_ENVIRONMENT_KEY,
      apiUrl: config.FLAGSMITH_API_URL,
      retries: 2,
      requestTimeoutSeconds: 3,
      enableAnalytics: false,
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

export async function syncFlagsmithIdentity(identity: FlagsmithIdentity): Promise<void> {
  if (!client) return
  await client.getIdentityFlags(identity.userId, {
    segment: identity.segment,
    country: identity.country,
    region: identity.region,
    lastLogin: identity.lastLogin ?? '',
    isActive: identity.isActive,
    genrePreference: JSON.stringify(identity.genrePreference),
  })
}

export async function checkFlagsmith(): Promise<'ok' | 'not_configured'> {
  if (!client) return 'not_configured'
  await client.getEnvironmentFlags()
  return 'ok'
}
