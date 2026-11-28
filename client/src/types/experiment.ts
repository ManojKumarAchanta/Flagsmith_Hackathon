import type { ThemeId } from '@/config/theme.config'

export type Segment = 'treatment' | 'control' | 'outside'

export interface ExperimentConfig {
  activeWindowDays: number
  metricsEnabledSegments: Segment[]
  railsOverrides: Record<string, unknown>
  genrePopup: {
    enabled: boolean
    showOncePerUser: boolean
    maxSelections: number
  }
  tileHoverDelayMs: number
  railTileLimit: number
  comingSoonCheck: boolean
  theme?: ThemeId
}
