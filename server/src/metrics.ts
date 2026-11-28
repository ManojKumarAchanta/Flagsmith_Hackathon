import { sql } from 'kysely'
import { db } from './db.js'
import { metricsEnabledSegments } from './config.js'
import { metricsAreEnabledFor } from './metrics-policy.js'
import type { Segment } from './schema.js'
export { metricsAreEnabledFor } from './metrics-policy.js'

export interface MetricEventInput {
  eventId: string
  timestamp: string
  userId: string
  sessionId: string
  segment?: Segment
  country?: string
  region?: string
  deviceType: 'mobile' | 'tablet' | 'desktop'
  eventType: string
  railId?: string
  railTitle?: string
  railPosition?: number
  tilePosition?: number
  itemKey?: string
  mediaType?: 'movie' | 'tv'
  genreIds: number[]
  metadata?: Record<string, string | number | boolean>
}

export async function saveEvent(event: MetricEventInput, user: {
  id: string
  segment: Segment
  country: string
  region: string
}): Promise<boolean> {
  if (!metricsAreEnabledFor(user.segment, metricsEnabledSegments)) return false
  const occurredAt = new Date(event.timestamp)
  if (!Number.isFinite(occurredAt.getTime()) || occurredAt.getTime() > Date.now() + 300000) {
    throw new Error('Invalid event timestamp')
  }

  const inserted = await db.insertInto('events').values({
    event_id: event.eventId,
    user_id: user.id,
    session_id: event.sessionId,
    segment: user.segment,
    event_type: event.eventType,
    rail_id: event.railId ?? null,
    rail_position: event.railPosition ?? null,
    tile_position: event.tilePosition ?? null,
    item_key: event.itemKey ?? null,
    media_type: event.mediaType ?? null,
    genre_ids: event.genreIds,
    country: user.country,
    region: user.region,
    occurred_at: occurredAt,
    metadata: event.metadata ?? {},
  }).onConflict((conflict) => conflict.column('event_id').doNothing()).returning('event_id').executeTakeFirst()

  await db.insertInto('sessions').values({
    session_id: event.sessionId,
    user_id: user.id,
    segment: user.segment,
    started_at: occurredAt,
    ended_at: event.eventType === 'session_end' ? occurredAt : null,
    active_seconds: 0,
    device_type: event.deviceType,
  }).onConflict((conflict) => conflict.column('session_id').doNothing()).execute()
  if (event.eventType === 'session_end') {
    const session = await db.selectFrom('sessions').select('started_at').where('session_id', '=', event.sessionId).executeTakeFirst()
    const activeSeconds = typeof event.metadata?.activeSeconds === 'number'
      ? Math.max(0, Math.floor(event.metadata.activeSeconds))
      : Math.max(0, Math.floor((occurredAt.getTime() - new Date(session?.started_at ?? occurredAt).getTime()) / 1000))
    await db.updateTable('sessions').set({
      ended_at: occurredAt,
      ...(activeSeconds === undefined ? {} : { active_seconds: activeSeconds }),
    }).where('session_id', '=', event.sessionId).execute()
  }

  await db.updateTable('users').set({
    last_login_at: occurredAt,
    is_active: true,
  }).where('id', '=', user.id).execute()

  if (user.segment === 'treatment' && inserted) {
    await db.insertInto('dirty_users').values({ user_id: user.id })
      .onConflict((conflict) => conflict.column('user_id').doUpdateSet({ marked_at: new Date() })).execute()
  }
  return Boolean(inserted)
}

export async function engagementSummary(segment: Segment) {
  const result = await sql<{
    sessions: string
    active_seconds: string | null
    users: string
    clicks: string
    impressions: string
    detail_opens: string
    event_count: string
  }>`SELECT
       (SELECT count(*) FROM sessions WHERE segment=${segment})::text AS sessions,
       (SELECT coalesce(sum(active_seconds),0) FROM sessions WHERE segment=${segment})::text AS active_seconds,
       (SELECT count(*) FROM users WHERE segment=${segment})::text AS users,
       (SELECT count(*) FROM events WHERE segment=${segment} AND event_type='tile_click')::text AS clicks,
       (SELECT count(*) FROM events WHERE segment=${segment} AND event_type='tile_impression')::text AS impressions,
       (SELECT count(*) FROM events WHERE segment=${segment} AND event_type='detail_open')::text AS detail_opens,
       (SELECT count(*) FROM events WHERE segment=${segment})::text AS event_count`.execute(db)
  return result.rows[0]
}
