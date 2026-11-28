
export type MetricEventType =
  | 'session_start' | 'session_end' | 'page_view' | 'rail_impression'
  | 'tile_impression' | 'tile_click' | 'tile_hover' | 'rail_scroll'
  | 'rail_arrow_click' | 'detail_open' | 'detail_close' | 'search'
  | 'genre_selected' | 'genre_popup_dismissed' | 'login'

export interface MetricEvent {
  eventId: string
  timestamp: string
  userId: string
  sessionId: string
  segment: 'treatment' | 'control'
  country: string
  region: string
  deviceType: 'mobile' | 'tablet' | 'desktop'
  eventType: MetricEventType
  railId?: string
  railTitle?: string
  railPosition?: number
  tilePosition?: number
  itemKey?: string
  mediaType?: string
  genreIds: number[]
  metadata?: Record<string, string | number | boolean>
}
