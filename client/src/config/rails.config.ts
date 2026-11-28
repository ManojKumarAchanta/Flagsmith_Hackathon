import type { RailDefinition } from '@/types/rails'

const allSegments = ['control', 'treatment', 'outside'] as const
const treatmentOnly = ['treatment'] as const

export const railsConfig: RailDefinition[] = [
  {
    id: 'trending',
    title: 'Trending Now',
    order: 3,
    source: { sortField: 'popularity', sortDirection: 'desc', limit: 20 },
    visibleForSegments: [...allSegments],
  },
  {
    id: 'top-movies',
    title: 'Top Rated Movies',
    order: 4,
    source: { mediaType: 'movie', sortField: 'voteAverage', sortDirection: 'desc', limit: 20, minVoteCount: 10 },
    visibleForSegments: [...allSegments],
  },
  {
    id: 'top-tv',
    title: 'Top Rated TV Shows',
    order: 5,
    source: { mediaType: 'tv', sortField: 'voteAverage', sortDirection: 'desc', limit: 20, minVoteCount: 10 },
    visibleForSegments: [...allSegments],
  },
  {
    id: 'popular-country-movies',
    title: 'Popular in {country}',
    order: 1,
    kind: 'country',
    source: { mediaType: 'movie', sortField: 'popularity', sortDirection: 'desc', limit: 20 },
    visibleForSegments: [...allSegments],
  },
  {
    id: 'popular-country-tv',
    title: 'Popular in {country}',
    order: 2,
    kind: 'country',
    source: { mediaType: 'tv', sortField: 'popularity', sortDirection: 'desc', limit: 20 },
    visibleForSegments: [...allSegments],
  },
  {
    id: 'made-for-you',
    title: 'Made for You',
    order: 6,
    kind: 'personalized',
    dynamic: true,
    source: { sortField: 'popularity', sortDirection: 'desc', limit: 20 },
    visibleForSegments: [...treatmentOnly],
  },
  {
    id: 'off-the-radar',
    title: 'Off the Radar',
    order: 7,
    kind: 'hidden',
    dynamic: true,
    source: { highRatingLowPopularity: true, sortField: 'voteAverage', sortDirection: 'desc', limit: 20, minVoteCount: 10 },
    visibleForSegments: [...treatmentOnly],
  },
]
