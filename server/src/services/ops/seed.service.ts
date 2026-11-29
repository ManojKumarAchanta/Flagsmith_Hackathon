import { createHash } from 'node:crypto'
import { sql } from 'kysely'
import catalogue from '../../../../client/public/drama_catalogue.json' with { type: 'json' }
import { config } from '../../config.js'
import { buildRealisticName } from '../../constants/names.constants.js'
import {
  CATALOGUE_SEED_BATCH_SIZE,
  DEVICE_TYPES,
  MS_PER_DAY,
  ONBOARD_DEFAULTS,
  USER_COUNTRIES,
} from '../../constants/ops.constants.js'
import { db } from '../../db.js'
import type { OnboardUsersPayload } from '../../types/ops.types.js'

/** Computes a deterministic bucket in [0, 100) for a given external user ID. */
export function stableBucket(externalId: string): number {
  const digest = createHash('sha256').update(`${externalId}:${config.ROLLOUT_SALT}`).digest()
  return (digest.readUInt32BE(0) % 100000) / 1000
}

/** Deterministic linear congruential generator for reproducible synthetic user data. */
export function seededRandom(seed: number): () => number {
  let state = seed >>> 0
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0
    return state / 0x100000000
  }
}

/** Seeds or updates all catalogue items from the checked-in drama catalogue JSON. */
export async function seedCatalogue(): Promise<{ seeded: number }> {
  const today = new Date().toISOString().slice(0, 10)
  const records = catalogue.map((item) => ({
    item_key: `${item.region}-${item.media_type}-${item.tmdb_id}`,
    tmdb_id: item.tmdb_id,
    media_type: item.media_type,
    title: item.title,
    original_title: item.original_title,
    overview: item.overview || null,
    release_date: item.release_date || null,
    original_language: item.original_language,
    genre_ids: item.genre_ids,
    popularity: item.popularity,
    vote_average: item.vote_average,
    vote_count: item.vote_count,
    poster_url: item.poster_url,
    backdrop_url: item.backdrop_url,
    country: item.country,
    region: item.region,
    is_upcoming: Boolean(item.release_date && item.release_date > today),
  }))

  await db.transaction().execute(async (trx) => {
    for (let index = 0; index < records.length; index += CATALOGUE_SEED_BATCH_SIZE) {
      await trx
        .insertInto('catalogue_items')
        .values(records.slice(index, index + CATALOGUE_SEED_BATCH_SIZE))
        .onConflict((conflict) =>
          conflict.column('item_key').doUpdateSet((eb) => ({
            title: eb.ref('excluded.title'),
            overview: eb.ref('excluded.overview'),
            release_date: eb.ref('excluded.release_date'),
            poster_url: eb.ref('excluded.poster_url'),
            backdrop_url: eb.ref('excluded.backdrop_url'),
            is_upcoming: eb.ref('excluded.is_upcoming'),
          })),
        )
        .execute()
    }
  })

  return { seeded: records.length }
}

/** Generates and upserts synthetic demo users across configured countries and devices. */
export async function onboardUsers(
  payload: OnboardUsersPayload | Record<string, unknown>,
): Promise<{ total: number; active: number; inactive: number; flushed: boolean }> {
  const total = Number(payload.total ?? ONBOARD_DEFAULTS.TOTAL_USERS)
  const active = Number(payload.active ?? ONBOARD_DEFAULTS.ACTIVE_USERS)
  const seed = Number(payload.seed ?? ONBOARD_DEFAULTS.SEED)
  const activeWindowDays = Number(payload.activeWindowDays ?? config.ACTIVE_WINDOW_DAYS)
  const flush = payload.flush === true

  if (!Number.isInteger(total) || total < 1 || !Number.isInteger(active) || active < 0 || active > total) {
    throw new Error('Invalid total/active counts')
  }

  if (flush) {
    const realUser = await db
      .selectFrom('users')
      .select('id')
      .where('external_id', 'not like', 'mock-user-%')
      .limit(1)
      .executeTakeFirst()

    if (!realUser) {
      console.log(JSON.stringify({ event: 'onboard_flush_truncate_start' }))
      await sql`
        TRUNCATE TABLE
          events,
          sessions,
          user_item_scores,
          user_genre_affinity,
          user_country_affinity,
          user_rail_ranking,
          dirty_users,
          users
        RESTART IDENTITY CASCADE
      `.execute(db)
      console.log(JSON.stringify({ event: 'onboard_flush_truncate_done' }))
    } else {
      const mockUsers = await db
        .selectFrom('users')
        .select(['id', 'segment'])
        .where('external_id', 'like', 'mock-user-%')
        .execute()
      const mockIds = mockUsers.map((user) => user.id)
      const scoredIds = mockUsers.filter((user) => user.segment === 'treatment').map((user) => user.id)
      console.log(JSON.stringify({ event: 'onboard_flush_start', mockCount: mockIds.length, scoredCount: scoredIds.length }))

      const SCORE_DELETE_BATCH = 100
      for (let index = 0; index < scoredIds.length; index += SCORE_DELETE_BATCH) {
        const batchIds = scoredIds.slice(index, index + SCORE_DELETE_BATCH)
        const batchArray = sql<string[]>`ARRAY[${sql.join(batchIds)}]::uuid[]`
        await sql`DELETE FROM user_item_scores WHERE user_id = ANY(${batchArray})`.execute(db)
        console.log(JSON.stringify({ event: 'onboard_flush_scores_progress', deletedUsers: Math.min(index + SCORE_DELETE_BATCH, scoredIds.length), total: scoredIds.length }))
      }

      const USER_DELETE_BATCH = 1000
      for (let index = 0; index < mockIds.length; index += USER_DELETE_BATCH) {
        const batchIds = mockIds.slice(index, index + USER_DELETE_BATCH)
        const batchArray = sql<string[]>`ARRAY[${sql.join(batchIds)}]::uuid[]`
        await db.transaction().execute(async (trx) => {
          await sql`DELETE FROM events WHERE user_id = ANY(${batchArray})`.execute(trx)
          await sql`DELETE FROM sessions WHERE user_id = ANY(${batchArray})`.execute(trx)
          await sql`DELETE FROM user_genre_affinity WHERE user_id = ANY(${batchArray})`.execute(trx)
          await sql`DELETE FROM user_country_affinity WHERE user_id = ANY(${batchArray})`.execute(trx)
          await sql`DELETE FROM user_rail_ranking WHERE user_id = ANY(${batchArray})`.execute(trx)
          await sql`DELETE FROM dirty_users WHERE user_id = ANY(${batchArray})`.execute(trx)
          await sql`DELETE FROM users WHERE id = ANY(${batchArray})`.execute(trx)
        })
        console.log(JSON.stringify({ event: 'onboard_flush_users_progress', deletedUsers: Math.min(index + USER_DELETE_BATCH, mockIds.length), total: mockIds.length }))
      }
    }
  }

  const random = seededRandom(seed)
  const now = Date.now()
  const users = Array.from({ length: total }, (_, index) => {
    const country = USER_COUNTRIES[index % USER_COUNTRIES.length]!
    const isActive = index < active
    const daysAgo = isActive
      ? random() * activeWindowDays
      : activeWindowDays + 1 + random() * ONBOARD_DEFAULTS.INACTIVE_MAX_DAYS
    const userId = `mock-user-${String(index + 1).padStart(6, '0')}`

    return {
      external_id: userId,
      name: buildRealisticName(country.region, Math.floor(index / USER_COUNTRIES.length)),
      email: null,
      country: country.country,
      region: country.region,
      language: country.language,
      device_type: DEVICE_TYPES[Math.floor(random() * DEVICE_TYPES.length)]!,
      last_login_at: new Date(now - daysAgo * MS_PER_DAY),
      is_active: isActive,
      segment: 'outside' as const,
      bucket: stableBucket(userId),
      segment_assigned_at: null,
      genre_preference: [],
      is_admin: false,
    }
  })

  console.log(JSON.stringify({ event: 'onboard_insert_start', total, active }))
  await sql`
    INSERT INTO users (
      external_id, name, email, country, region, language,
      device_type, last_login_at, is_active, segment, bucket,
      segment_assigned_at, genre_preference, is_admin
    )
    SELECT
      u.external_id, u.name, NULL, u.country, u.region, u.language,
      u.device_type::text, u.last_login_at, u.is_active, 'outside'::segment, u.bucket,
      NULL, ARRAY[]::text[], false
    FROM UNNEST(
      ${users.map((u) => u.external_id)}::text[],
      ${users.map((u) => u.name)}::text[],
      ${users.map((u) => u.country)}::text[],
      ${users.map((u) => u.region)}::text[],
      ${users.map((u) => u.language)}::text[],
      ${users.map((u) => u.device_type)}::text[],
      ${users.map((u) => u.last_login_at.toISOString())}::timestamptz[],
      ${users.map((u) => u.is_active)}::boolean[],
      ${users.map((u) => u.bucket)}::numeric[]
    ) AS u(external_id, name, country, region, language, device_type, last_login_at, is_active, bucket)
    ON CONFLICT (external_id) DO UPDATE SET
      name = EXCLUDED.name,
      country = EXCLUDED.country,
      region = EXCLUDED.region,
      language = EXCLUDED.language,
      device_type = EXCLUDED.device_type,
      last_login_at = EXCLUDED.last_login_at,
      is_active = EXCLUDED.is_active,
      bucket = EXCLUDED.bucket
  `.execute(db)

  console.log(JSON.stringify({ event: 'onboard_complete', total, active, flushed: flush }))
  return { total, active, inactive: total - active, flushed: flush }
}
