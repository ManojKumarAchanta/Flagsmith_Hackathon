import type { RailDefinition } from '@/types/rails'

export const railsConfig: RailDefinition[] = [
  { id: 'trending', title: 'Trending Now', order: 1, source: { sortField: 'popularity', sortDirection: 'desc', limit: 20 }, visibleForSegments: ['control', 'treatment', 'outside'] },
  { id: 'top-movies', title: 'Top Rated Movies', order: 2, source: { mediaType: 'movie', sortField: 'voteAverage', sortDirection: 'desc', limit: 20, minVoteCount: 10 }, visibleForSegments: ['control', 'treatment', 'outside'] },
  { id: 'top-tv', title: 'Top Rated TV Shows', order: 3, source: { mediaType: 'tv', sortField: 'voteAverage', sortDirection: 'desc', limit: 20, minVoteCount: 10 }, visibleForSegments: ['control', 'treatment', 'outside'] },
  { id: 'popular-country-movies', title: 'Popular in {country}', order: 4, source: { mediaType: 'movie', sortField: 'popularity', sortDirection: 'desc', limit: 20 }, visibleForSegments: ['control', 'treatment', 'outside'], kind: 'country' },
  { id: 'popular-country-tv', title: 'Popular in {country}', order: 5, source: { mediaType: 'tv', sortField: 'popularity', sortDirection: 'desc', limit: 20 }, visibleForSegments: ['control', 'treatment', 'outside'], kind: 'country' },
  { id: 'bollywood-movies', title: 'Bollywood Drama Movies', order: 6, country: 'India', region: 'IN', dynamic: true, source: { mediaType: 'movie', region: 'IN', sortField: 'popularity', sortDirection: 'desc', limit: 20 }, visibleForSegments: ['treatment'] },
  { id: 'korean-tv', title: 'K-Drama Series', order: 7, country: 'South Korea', region: 'KR', dynamic: true, source: { mediaType: 'tv', region: 'KR', sortField: 'popularity', sortDirection: 'desc', limit: 20 }, visibleForSegments: ['treatment'] },
  { id: 'japanese-movies', title: 'Japanese Cinema', order: 8, country: 'Japan', region: 'JP', dynamic: true, source: { mediaType: 'movie', region: 'JP', sortField: 'popularity', sortDirection: 'desc', limit: 20 }, visibleForSegments: ['treatment'] },
  { id: 'french-movies', title: 'French Film Picks', order: 9, country: 'France', region: 'FR', dynamic: true, source: { mediaType: 'movie', region: 'FR', sortField: 'popularity', sortDirection: 'desc', limit: 20 }, visibleForSegments: ['treatment'] },
  { id: 'spanish-tv', title: 'Spanish Series', order: 10, country: 'Spain', region: 'ES', dynamic: true, source: { mediaType: 'tv', region: 'ES', sortField: 'popularity', sortDirection: 'desc', limit: 20 }, visibleForSegments: ['treatment'] },
  { id: 'brazilian-tv', title: 'Brazilian Telenovelas', order: 11, country: 'Brazil', region: 'BR', dynamic: true, source: { mediaType: 'tv', region: 'BR', sortField: 'popularity', sortDirection: 'desc', limit: 20 }, visibleForSegments: ['treatment'] },
  { id: 'mexican-tv', title: 'Mexican Telenovelas', order: 12, country: 'Mexico', region: 'MX', dynamic: true, source: { mediaType: 'tv', region: 'MX', sortField: 'popularity', sortDirection: 'desc', limit: 20 }, visibleForSegments: ['treatment'] },
  { id: 'american-tv', title: 'American Prestige TV', order: 13, country: 'United States', region: 'US', dynamic: true, source: { mediaType: 'tv', region: 'US', sortField: 'popularity', sortDirection: 'desc', limit: 20 }, visibleForSegments: ['treatment'] },
  { id: 'picked-genre', title: 'Because You Picked {genre}', order: 14, kind: 'genre', dynamic: true, source: { genreIds: [], sortField: 'popularity', sortDirection: 'desc', limit: 20 }, visibleForSegments: ['treatment'] },
  { id: 'new-upcoming', title: 'New & Upcoming', order: 15, kind: 'upcoming', dynamic: true, source: { upcoming: true, sortField: 'releaseDate', sortDirection: 'asc', limit: 20 }, visibleForSegments: ['treatment'] },
  { id: 'hidden-gems', title: 'Hidden Gems', order: 16, kind: 'hidden', dynamic: true, source: { highRatingLowPopularity: true, sortField: 'popularity', sortDirection: 'asc', limit: 20, minVoteCount: 10 }, visibleForSegments: ['treatment'] },
]
