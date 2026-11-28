export const catalogueKey = (region: string, mediaType: string, tmdbId: number): string =>
  `${region}-${mediaType}-${tmdbId}`
