import type { CatalogueItem, RawCatalogueItem } from '@/types/catalogue'
import rawCatalogue from '@/data/drama_catalogue.json'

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

export const loadCatalogue = async (): Promise<CatalogueItem[]> =>
  (rawCatalogue as unknown as RawCatalogueItem[]).map(normalize)

export const normalizeCatalogue = (items: RawCatalogueItem[]): CatalogueItem[] =>
  items.map(normalize)
