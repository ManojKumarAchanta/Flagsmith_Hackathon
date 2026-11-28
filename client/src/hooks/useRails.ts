import { useMemo } from 'react'
import { useAppSelector } from '@/app/hooks'
import { railsConfig } from '@/config/rails.config'
import type { RailDefinition } from '@/types/rails'
import { appConfig } from '@/config/app.config'
import { genres } from '@/config/genres.config'

export const useRails = (): RailDefinition[] => {
  const segment = useAppSelector((state) => state.experiment.segment)
  const country = useAppSelector((state) => state.auth.user?.country)
  const genreIds = useAppSelector((state) => state.preferences.genreIds)
  const config = useAppSelector((state) => state.experiment.config)

  return useMemo(() => railsConfig
    .filter((rail) => rail.visibleForSegments.includes(segment))
    .filter((rail) => !rail.requiresFlag || false)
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
          region: rail.source.region ?? (rail.kind === 'country' ? appConfig.countryNames[stateRegion(country)] : rail.source.region),
        },
      }
    })
    .sort((a, b) => a.order - b.order), [segment, country, genreIds, config.railTileLimit])
}

const stateRegion = (country?: string): string =>
  Object.entries(appConfig.countryNames).find(([, name]) => name === country)?.[0] ?? 'US'
