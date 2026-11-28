export interface BotProfile {
  clickPropensity: number
  sessionMinutes: { min: number; max: number }
  scrollPropensity: number
}

export const botProfiles: Record<'treatment' | 'control', BotProfile> = {
  treatment: { clickPropensity: 0.22, sessionMinutes: { min: 8, max: 24 }, scrollPropensity: 0.75 },
  control: { clickPropensity: 0.08, sessionMinutes: { min: 3, max: 10 }, scrollPropensity: 0.35 },
}
