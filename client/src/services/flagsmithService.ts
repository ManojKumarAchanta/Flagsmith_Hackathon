import flagsmith from 'flagsmith'
import type { ExperimentConfig, Segment } from '@/types/experiment'
import { defaultExperimentConfig } from '@/config/defaultExperimentConfig'

export interface FlagsmithTraits {
  country: string
  region: string
  lastLogin: string
  isActive: boolean
  platform: string
  genrePreference: number[]
}

export const resolveVariantSegment = (variant: unknown): Segment =>
  variant === 'treatment' || variant === 'control' ? variant : 'outside'

export const flagsmithService = {
  async initialize(userId: string, traits: FlagsmithTraits): Promise<{ segment: Segment; config: ExperimentConfig }> {
    const environmentId = import.meta.env.VITE_FLAGSMITH_ENVIRONMENT_ID as string | undefined
    if (!environmentId) return resolveFallback(traits)
    try {
      await flagsmith.init({
        environmentID: environmentId,
        api: import.meta.env.VITE_FLAGSMITH_API_URL as string | undefined,
        identity: userId,
        traits: {
          country: traits.country,
          region: traits.region,
          lastLogin: traits.lastLogin,
          isActive: traits.isActive,
          platform: traits.platform,
          genrePreference: traits.genrePreference.join(','),
        },
      })
      const variant = flagsmith.getValue('dynamic_rails_experiment') as unknown
      const segment: Segment = variant === 'treatment' || variant === 'control' ? variant : 'outside'
      const remote = flagsmith.getValue('experiment_config', { json: true }) as Partial<ExperimentConfig> | null
      return {
        segment,
        config: mergeConfig(remote),
      }
    } catch {
      return resolveFallback(traits)
    }
  },
  setTraits(traits: FlagsmithTraits): void {
    void flagsmith.setTraits({
      country: traits.country,
      region: traits.region,
      lastLogin: traits.lastLogin,
      isActive: traits.isActive,
      platform: traits.platform,
      genrePreference: traits.genrePreference.join(','),
    })
  },
}

const mergeConfig = (remote: Partial<ExperimentConfig> | null): ExperimentConfig => ({
  ...defaultExperimentConfig,
  ...(remote ?? {}),
  genrePopup: { ...defaultExperimentConfig.genrePopup, ...(remote?.genrePopup ?? {}) },
})

const resolveFallback = (traits: FlagsmithTraits): { segment: Segment; config: ExperimentConfig } => ({
  segment: traits.isActive ? 'outside' : 'outside',
  config: defaultExperimentConfig,
})
