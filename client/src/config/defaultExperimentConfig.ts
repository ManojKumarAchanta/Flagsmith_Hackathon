import type { ExperimentConfig } from '@/types/experiment'
import { DEFAULT_THEME_ID } from '@/config/theme.config'

export const defaultExperimentConfig: ExperimentConfig = {
  activeWindowDays: 15,
  metricsEnabledSegments: ['treatment', 'control'],
  railsOverrides: {},
  genrePopup: { enabled: true, showOncePerUser: true, maxSelections: 3 },
  tileHoverDelayMs: 300,
  railTileLimit: 20,
  comingSoonCheck: true,
  theme: DEFAULT_THEME_ID,
}
