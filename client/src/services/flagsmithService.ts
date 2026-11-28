import flagsmith from 'flagsmith'
import type { ExperimentConfig, Segment } from '@/types/experiment'
import { defaultExperimentConfig } from '@/config/defaultExperimentConfig'
import { CUSTOM_THEME_STORAGE_KEY, THEME_STORAGE_KEY, applyTheme, resolveThemeId, type CustomThemeColors } from '@/config/theme.config'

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

function readSavedCustomColors(): CustomThemeColors | null {
  if (typeof localStorage === 'undefined') return null
  try {
    const raw = localStorage.getItem(CUSTOM_THEME_STORAGE_KEY)
    return raw ? (JSON.parse(raw) as CustomThemeColors) : null
  } catch {
    return null
  }
}

function applyResolvedTheme(remoteTheme: unknown): void {
  const localOverride = typeof localStorage !== 'undefined' ? localStorage.getItem(THEME_STORAGE_KEY) : null
  const themeId = resolveThemeId(localOverride ?? remoteTheme ?? defaultExperimentConfig.theme)
  applyTheme(themeId, readSavedCustomColors())
}

export const flagsmithService = {
  async initTheme(): Promise<void> {
    const localOverride = typeof localStorage !== 'undefined' ? localStorage.getItem(THEME_STORAGE_KEY) : null
    if (localOverride) {
      applyTheme(resolveThemeId(localOverride), readSavedCustomColors())
      return
    }
    const environmentId = import.meta.env.VITE_FLAGSMITH_ENVIRONMENT_ID as string | undefined
    if (!environmentId) {
      applyTheme(resolveThemeId(defaultExperimentConfig.theme))
      return
    }
    try {
      await flagsmith.init({
        environmentID: environmentId,
        api: import.meta.env.VITE_FLAGSMITH_API_URL as string | undefined,
      })
      const remoteTheme = flagsmith.getValue('app_theme') as unknown
      const remoteConfig = flagsmith.getValue('experiment_config', { json: true }) as Partial<ExperimentConfig> | null
      applyResolvedTheme(remoteTheme ?? remoteConfig?.theme)
    } catch {
      applyTheme(resolveThemeId(defaultExperimentConfig.theme))
    }
  },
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
      const remoteTheme = flagsmith.getValue('app_theme') as unknown
      const merged = mergeConfig(remote, remoteTheme)
      applyResolvedTheme(merged.theme)
      return {
        segment,
        config: merged,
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

const mergeConfig = (remote: Partial<ExperimentConfig> | null, remoteTheme?: unknown): ExperimentConfig => ({
  ...defaultExperimentConfig,
  ...(remote ?? {}),
  theme: resolveThemeId(remoteTheme ?? remote?.theme ?? defaultExperimentConfig.theme),
  genrePopup: { ...defaultExperimentConfig.genrePopup, ...(remote?.genrePopup ?? {}) },
})

const resolveFallback = (traits: FlagsmithTraits): { segment: Segment; config: ExperimentConfig } => {
  applyResolvedTheme(defaultExperimentConfig.theme)
  return {
    segment: traits.isActive ? 'outside' : 'outside',
    config: defaultExperimentConfig,
  }
}
