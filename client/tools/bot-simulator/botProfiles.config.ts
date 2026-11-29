export interface BotProfile {
  clickPropensity: number
  personalizedClickBoost: number
  hoverPropensity: number
  scrollPropensity: number
  sessionMinutes: { min: number; max: number }
}

export const botProfiles: Record<'treatment' | 'control', BotProfile> = {
  treatment: {
    clickPropensity: 0.16,
    personalizedClickBoost: 1.75,
    hoverPropensity: 0.42,
    scrollPropensity: 0.8,
    sessionMinutes: { min: 16, max: 30 },
  },
  control: {
    clickPropensity: 0.05,
    personalizedClickBoost: 1,
    hoverPropensity: 0.12,
    scrollPropensity: 0.25,
    sessionMinutes: { min: 1, max: 2.5 },
  },
}
