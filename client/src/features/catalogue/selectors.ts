import { createSelector } from '@reduxjs/toolkit'
import type { RootState } from '@/app/store'
import type { RailDefinition } from '@/types/rails'
import type { CatalogueItem } from '@/types/catalogue'

export const selectCatalogue = (state: RootState) => state.catalogue.items

export const selectRailItems = (rail: RailDefinition, genreIds: number[] = []) =>
  createSelector(
    [selectCatalogue],
    (items): CatalogueItem[] => {
      let result = [...items]
      const source = rail.source
      if (source.mediaType) result = result.filter((item) => item.mediaType === source.mediaType)
      if (source.region) result = result.filter((item) => item.region === source.region)
      if (source.genreIds?.length) result = result.filter((item) => source.genreIds!.some((id) => item.genreIds.includes(id)))
      if (rail.kind === 'genre' && genreIds.length) result = result.filter((item) => genreIds.some((id) => item.genreIds.includes(id)))
      if (source.minVoteCount) result = result.filter((item) => item.voteCount >= source.minVoteCount!)
      if (source.upcoming) result = result.filter((item) => item.releaseDate >= new Date().toISOString().slice(0, 10))
      if (source.highRatingLowPopularity) result = result.filter((item) => item.voteAverage >= 7 && item.popularity < 30)
      const fieldMap = {
        popularity: 'popularity',
        voteAverage: 'voteAverage',
        releaseDate: 'releaseDate',
        title: 'title',
      } as const
      const field = fieldMap[source.sortField]
      result.sort((a, b) => {
        const av = a[field] as number | string
        const bv = b[field] as number | string
        const cmp = typeof av === 'number' && typeof bv === 'number' ? av - bv : String(av).localeCompare(String(bv))
        return source.sortDirection === 'desc' ? -cmp : cmp
      })
      return result.slice(0, source.limit)
    },
  )
