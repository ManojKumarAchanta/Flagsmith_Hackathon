import type { ColumnType, Generated } from 'kysely'

export type Segment = 'treatment' | 'control' | 'outside'
export type MediaType = 'movie' | 'tv'
type Timestamp = ColumnType<Date, Date | string | undefined, Date | string>

export interface Database {
  users: {
    id: Generated<string>
    external_id: string
    name: string
    email: string | null
    country: string
    region: string
    language: string
    device_type: 'mobile' | 'tablet' | 'desktop'
    created_at: Generated<Timestamp>
    last_login_at: Timestamp | null
    is_active: Generated<boolean>
    segment: Generated<Segment>
    bucket: number
    segment_assigned_at: Timestamp | null
    genre_preference: Generated<string[]>
    is_admin: Generated<boolean>
    password_hash: Generated<string | null>
  }
  catalogue_items: {
    item_key: string
    tmdb_id: number
    media_type: MediaType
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
    is_upcoming: boolean
  }
  rails_config: {
    rail_id: string
    title: string
    kind: 'baseline' | 'dynamic'
    order: number
    pinned: boolean
    visible_segments: Segment[]
    filter: Record<string, unknown>
    limit: number
    enabled: boolean
  }
  sessions: {
    session_id: string
    user_id: string
    segment: Segment
    started_at: Timestamp
    ended_at: Timestamp | null
    active_seconds: number
    device_type: string
  }
  events: {
    event_id: string
    user_id: string
    session_id: string
    segment: Segment
    event_type: string
    rail_id: string | null
    rail_position: number | null
    tile_position: number | null
    item_key: string | null
    media_type: MediaType | null
    genre_ids: number[]
    country: string
    region: string
    occurred_at: Timestamp
    received_at: Generated<Timestamp>
    metadata: Record<string, unknown>
  }
  user_item_scores: { user_id: string; item_key: string; score: number }
  user_genre_affinity: { user_id: string; genre_id: number; score: number }
  user_country_affinity: { user_id: string; region: string; score: number }
  user_rail_ranking: { user_id: string; rail_id: string; score: number; ranked_at: Timestamp }
  experiment_config: { key: string; value: Record<string, unknown>; updated_at: Timestamp }
  experiment_config_audit: { id: Generated<string>; actor: string; old_config: Record<string, unknown>; new_config: Record<string, unknown>; created_at: Generated<Timestamp> }
  jobs: { id: string; task: string; status: string; result: Record<string, unknown>; error: string | null; created_at: Generated<Timestamp>; updated_at: Timestamp }
  dirty_users: { user_id: string; marked_at: Generated<Timestamp> }
}
