import type { MediaType } from './catalogue'
import type { Segment } from './experiment'

export interface RailSource {
  mediaType?: MediaType
  region?: string
  genreIds?: number[]
  sortField: 'popularity' | 'voteAverage' | 'releaseDate' | 'title'
  sortDirection: 'asc' | 'desc'
  limit: number
  minVoteCount?: number
  highRatingLowPopularity?: boolean
  upcoming?: boolean
}

export interface RailDefinition {
  id: string
  title: string
  description?: string
  order: number
  source: RailSource
  visibleForSegments: Segment[]
  requiresFlag?: string
  dynamic?: boolean
  country?: string
  region?: string
  kind?: 'country' | 'genre' | 'upcoming' | 'hidden' | 'personalized'
}
