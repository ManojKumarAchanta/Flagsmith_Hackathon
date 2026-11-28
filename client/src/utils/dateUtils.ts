export const isComingSoon = (releaseDate: string, enabled: boolean): boolean =>
  enabled && !!releaseDate && releaseDate > new Date().toISOString().slice(0, 10)
