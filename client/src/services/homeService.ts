import type { Segment } from '@/types/experiment'
import { apiRequest } from './apiService'
import { normalizeApiCatalogueItem, type ApiCatalogueItem } from './catalogueService'
import type { CatalogueItem } from '@/types/catalogue'

interface ApiHomeResponse {
  segment: Segment
  rails: Array<{
    railId: string
    title: string
    position: number
    items: ApiCatalogueItem[]
  }>
}

export interface HomeRail {
  railId: string
  title: string
  position: number
  items: CatalogueItem[]
}

export async function fetchHome(): Promise<{ segment: Segment; rails: HomeRail[] }> {
  const response = await apiRequest<ApiHomeResponse>('/home')
  return {
    segment: response.segment,
    rails: response.rails.map((rail) => ({
      ...rail,
      items: rail.items.map(normalizeApiCatalogueItem),
    })),
  }
}
