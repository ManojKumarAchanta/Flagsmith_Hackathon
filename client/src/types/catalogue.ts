export type MediaType = 'movie' | 'tv'

export interface CatalogueItem {
  id: string
  tmdbId: number
  mediaType: MediaType
  title: string
  originalTitle: string
  overview: string
  releaseDate: string
  originalLanguage: string
  originCountry: string[]
  genreIds: number[]
  genreId: number
  popularity: number
  voteAverage: number
  voteCount: number
  posterPath: string | null
  posterUrl: string | null
  backdropPath: string | null
  backdropUrl: string | null
  country: string
  region: string
  displayLanguage: string
}

export interface RawCatalogueItem {
  tmdb_id: number
  media_type: MediaType
  title: string
  original_title: string
  overview: string
  release_date: string
  original_language: string
  origin_country: string[]
  genre_ids: number[]
  genre_id: number
  popularity: number
  vote_average: number
  vote_count: number
  poster_path: string | null
  poster_url: string | null
  backdrop_path: string | null
  backdrop_url: string | null
  country: string
  region: string
  display_language: string
}
