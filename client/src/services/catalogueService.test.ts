import { describe, expect, it } from 'vitest'
import { normalizeCatalogue } from './catalogueService'
import type { RawCatalogueItem } from '@/types/catalogue'

describe('catalogue normalization', () => {
  it('creates composite keys and keeps null image URLs', () => {
    const raw: RawCatalogueItem = {
      tmdb_id: 42, media_type: 'movie', title: 'Test', original_title: 'Test',
      overview: '', release_date: '2026-01-01', original_language: 'en',
      origin_country: [], genre_ids: [18], genre_id: 18, popularity: 1,
      vote_average: 7, vote_count: 10, poster_path: null, poster_url: null,
      backdrop_path: null, backdrop_url: null, country: 'Mexico', region: 'MX',
      display_language: 'es-MX',
    }
    const [item] = normalizeCatalogue([raw])
    expect(item.id).toBe('MX-movie-42')
    expect(item.posterUrl).toBeNull()
  })
})
