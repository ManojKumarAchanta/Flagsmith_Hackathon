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
    const mockUsers = await db
      .selectFrom('users')
      .select('id')
      .where('external_id', 'like', 'mock-user-%')
      .execute()
    const mockIds = mockUsers.map((user) => user.id)
    const FLUSH_BATCH_SIZE = 25

    for (let index = 0; index < mockIds.length; index += FLUSH_BATCH_SIZE) {
      const batchIds = mockIds.slice(index, index + FLUSH_BATCH_SIZE)
      const batchArray = sql<string[]>`ARRAY[${sql.join(batchIds)}]::uuid[]`
      await db.transaction().execute(async (trx) => {
        await sql`DELETE FROM events WHERE user_id = ANY(${batchArray})`.execute(trx)
        await sql`DELETE FROM sessions WHERE user_id = ANY(${batchArray})`.execute(trx)
        await sql`DELETE FROM user_item_scores WHERE user_id = ANY(${batchArray})`.execute(trx)
        await sql`DELETE FROM user_genre_affinity WHERE user_id = ANY(${batchArray})`.execute(trx)
        await sql`DELETE FROM user_country_affinity WHERE user_id = ANY(${batchArray})`.execute(trx)
        await sql`DELETE FROM user_rail_ranking WHERE user_id = ANY(${batchArray})`.execute(trx)
        await sql`DELETE FROM dirty_users WHERE user_id = ANY(${batchArray})`.execute(trx)
        await sql`DELETE FROM users WHERE id = ANY(${batchArray})`.execute(trx)
      })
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

  await db.transaction().execute(async (trx) => {
    for (let index = 0; index < users.length; index += ONBOARD_DEFAULTS.BATCH_SIZE) {
      await trx
        .insertInto('users')
        .values(users.slice(index, index + ONBOARD_DEFAULTS.BATCH_SIZE))
        .onConflict((conflict) =>
          conflict.column('external_id').doUpdateSet((eb) => ({
            name: eb.ref('excluded.name'),
            country: eb.ref('excluded.country'),
            region: eb.ref('excluded.region'),
            language: eb.ref('excluded.language'),
            device_type: eb.ref('excluded.device_type'),
            last_login_at: eb.ref('excluded.last_login_at'),
            is_active: eb.ref('excluded.is_active'),
            bucket: eb.ref('excluded.bucket'),
          })),
        )
        .execute()
    }
  })

  return { total, active, inactive: total - active, flushed: flush }
}
