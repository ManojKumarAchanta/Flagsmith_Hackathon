export type ThemeId = 'velvet-saffron' | 'aurora-emerald' | 'royal-amethyst' | 'crimson-noir'

export interface ThemePalette {
  id: ThemeId
  label: string
  description: string
  colors: {
    background: string
    surface: string
    elevated: string
    primary: string
    hover: string
    accent: string
    text: string
    muted: string
  }
}

export const DEFAULT_THEME_ID: ThemeId = 'aurora-emerald'
export const THEME_STORAGE_KEY = 'stage-theme'
export const CUSTOM_THEME_STORAGE_KEY = 'stage-custom-colors'

export interface CustomThemeColors {
  primary?: string
  accent?: string
}

export const THEMES: Record<ThemeId, ThemePalette> = {
  'velvet-saffron': {
    id: 'velvet-saffron',
    label: 'Velvet Saffron',
    description: 'Deep midnight indigo with electric saffron-coral and bioluminescent teal',
    colors: {
      background: '11 13 20',    // #0B0D14
      surface: '19 23 36',       // #131724
      elevated: '31 38 59',      // #1F263B
      primary: '255 107 53',     // #FF6B35
      hover: '255 133 82',       // #FF8552
      accent: '46 196 182',      // #2EC4B6
      text: '248 250 252',       // #F8FAFC
      muted: '148 163 184',      // #94A3B8
    },
  },
  'aurora-emerald': {
    id: 'aurora-emerald',
    label: 'Aurora Emerald',
    description: 'Obsidian forest with luminous emerald and warm amber accents',
    colors: {
      background: '9 17 14',     // #09110E
      surface: '14 26 22',       // #0E1A16
      elevated: '24 43 37',      // #182B25
      primary: '16 185 129',     // #10B981
      hover: '52 211 153',       // #34D399
      accent: '245 158 11',      // #F59E0B
      text: '240 253 244',       // #F0FDF4
      muted: '148 163 184',      // #94A3B8
    },
  },
  'royal-amethyst': {
    id: 'royal-amethyst',
    label: 'Royal Amethyst',
    description: 'Deep plum noir with electric violet and neon rose highlights',
    colors: {
      background: '13 10 22',    // #0D0A16
      surface: '21 16 36',       // #151024
      elevated: '36 28 59',      // #241C3B
      primary: '168 85 247',     // #A855F7
      hover: '192 132 252',      // #C084FC
      accent: '236 72 153',      // #EC4899
      text: '250 245 255',       // #FAF5FF
      muted: '161 161 170',      // #A1A1AA
    },
  },
  'crimson-noir': {
    id: 'crimson-noir',
    label: 'Crimson Noir',
    description: 'Classic cinema charcoal with bold crimson highlights',
    colors: {
      background: '20 20 20',    // #141414
      surface: '24 24 24',       // #181818
      elevated: '47 47 47',      // #2F2F2F
      primary: '229 9 20',       // #E50914
      hover: '244 6 18',         // #F40612
      accent: '251 191 36',      // #FBBF24
      text: '255 255 255',       // #FFFFFF
      muted: '179 179 179',      // #B3B3B3
    },
  },
}

export function resolveThemeId(value: unknown): ThemeId {
  if (typeof value === 'string' && value in THEMES) {
    return value as ThemeId
  }
  return DEFAULT_THEME_ID
}

export function hexToRgbTriplet(hex: string): string | null {
  const clean = hex.trim().replace(/^#/, '')
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return null
  const r = Number.parseInt(clean.slice(0, 2), 16)
  const g = Number.parseInt(clean.slice(2, 4), 16)
  const b = Number.parseInt(clean.slice(4, 6), 16)
  return `${r} ${g} ${b}`
}

export function applyCustomColors(custom: any): void {
  if (typeof document === 'undefined') return
  const root = document.documentElement
  const primaryRgb = custom.primary ? hexToRgbTriplet(custom.primary) : null
  const accentRgb = custom.accent ? hexToRgbTriplet(custom.accent) : null
  if (primaryRgb) {
    root.style.setProperty('--color-primary', primaryRgb)
    root.style.setProperty('--color-hover', primaryRgb)
  }
  if (accentRgb) {
    root.style.setProperty('--color-accent', accentRgb)
  }
}

export function applyTheme(themeId: ThemeId, custom?: CustomThemeColors | null): ThemePalette {
  const palette = THEMES[themeId] ?? THEMES[DEFAULT_THEME_ID]
  if (typeof document !== 'undefined') {
    const root = document.documentElement
    root.style.setProperty('--color-background', palette.colors.background)
    root.style.setProperty('--color-surface', palette.colors.surface)
    root.style.setProperty('--color-elevated', palette.colors.elevated)
    root.style.setProperty('--color-primary', palette.colors.primary)
    root.style.setProperty('--color-hover', palette.colors.hover)
    root.style.setProperty('--color-accent', palette.colors.accent)
    root.style.setProperty('--color-text', palette.colors.text)
    root.style.setProperty('--color-muted', palette.colors.muted)
    root.dataset.theme = palette.id
    if (custom) applyCustomColors(custom)
  }
  return palette
}
