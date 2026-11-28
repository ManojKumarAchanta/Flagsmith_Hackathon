import { useMemo } from 'react'
import { useAppSelector } from '@/app/hooks'
import { railsConfig } from '@/config/rails.config'
import type { RailDefinition } from '@/types/rails'
import { genres } from '@/config/genres.config'

export const useRails = (): RailDefinition[] => {
  const segment = useAppSelector((state) => state.experiment.segment)
  const region = useAppSelector((state) => state.auth.user?.region)
  const country = useAppSelector((state) => state.auth.user?.country)
  const genreIds = useAppSelector((state) => state.preferences.genreIds)
  const config = useAppSelector((state) => state.experiment.config)

  return useMemo(() => railsConfig
    .filter((rail) => rail.visibleForSegments.includes(segment))
    .filter((rail) => !rail.requiresFlag || false)
    .filter((rail) => rail.kind !== 'genre' || genreIds.length > 0)
    .map((rail) => {
      let title = rail.title
      if (title.includes('{country}') && country) title = title.replace('{country}', country)
      if (title.includes('{genre}')) {
        title = title.replace('{genre}', genreIds.length ? genres[genreIds[0]] ?? 'Drama' : 'Drama')
      }
      return {
        ...rail,
        title,
        source: {
          ...rail.source,
          limit: config.railTileLimit || rail.source.limit,
          region: rail.source.region ?? (
            rail.kind === 'country' || rail.kind === 'personalized' ? region : undefined
          ),
        },
      }
    })
    .sort((a, b) => a.order - b.order), [segment, country, region, genreIds, config.railTileLimit])
}
