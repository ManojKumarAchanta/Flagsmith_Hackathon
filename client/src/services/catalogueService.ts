import type { CatalogueItem, RawCatalogueItem } from '@/types/catalogue'

export interface ApiCatalogueItem {
  item_key: string
  tmdb_id: number
  media_type: 'movie' | 'tv'
  title: string
  original_title: string
  overview: string | null
  release_date: string | null
  original_language: string
  genre_ids: number[]
  popularity: number
  vote_average: number
  vote_count: number
  poster_url: string | null
  backdrop_url: string | null
  country: string
  region: string
}

export const normalizeApiCatalogueItem = (item: ApiCatalogueItem): CatalogueItem => ({
  id: item.item_key,
  tmdbId: item.tmdb_id,
  mediaType: item.media_type,
  title: item.title,
  originalTitle: item.original_title,
  overview: item.overview ?? '',
  releaseDate: item.release_date ?? '',
  originalLanguage: item.original_language,
  originCountry: [],
  genreIds: item.genre_ids,
  genreId: item.genre_ids[0] ?? 18,
  popularity: item.popularity,
  voteAverage: item.vote_average,
  voteCount: item.vote_count,
  posterPath: null,
  posterUrl: item.poster_url,
  backdropPath: null,
  backdropUrl: item.backdrop_url,
  country: item.country,
  region: item.region,
  displayLanguage: item.original_language,
})

const normalize = (item: RawCatalogueItem): CatalogueItem => ({
  id: `${item.region}-${item.media_type}-${item.tmdb_id}`,
  tmdbId: item.tmdb_id,
  mediaType: item.media_type,
  title: item.title,
  originalTitle: item.original_title,
  overview: item.overview ?? '',
  releaseDate: item.release_date,
  originalLanguage: item.original_language,
  originCountry: item.origin_country ?? [],
  genreIds: item.genre_ids ?? [],
  genreId: item.genre_id,
  popularity: item.popularity,
  voteAverage: item.vote_average,
  voteCount: item.vote_count,
  posterPath: item.poster_path,
  posterUrl: item.poster_url,
  backdropPath: item.backdrop_path,
  backdropUrl: item.backdrop_url,
  country: item.country,
  region: item.region,
  displayLanguage: item.display_language,
})

export const loadCatalogue = async (): Promise<CatalogueItem[]> => {
  const response = await fetch(`${import.meta.env.BASE_URL}drama_catalogue.json`)
  if (!response.ok) {
    throw new Error(`Failed to load catalogue: ${response.status} ${response.statusText}`)
  }
  const rawCatalogue = await response.json() as RawCatalogueItem[]
  return rawCatalogue.map(normalize)
}

export const normalizeCatalogue = (items: RawCatalogueItem[]): CatalogueItem[] =>
  items.map(normalize)
