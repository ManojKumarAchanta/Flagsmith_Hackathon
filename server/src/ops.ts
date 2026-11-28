import { createHash, randomInt } from 'node:crypto'
import catalogue from '../../client/public/drama_catalogue.json' with { type: 'json' }
import { db } from './db.js'
import { config } from './config.js'
import { syncFlagsmithIdentity } from './flagsmith.js'
import { assignSegments } from './rollout.js'
import { sql } from 'kysely'
import { z } from 'zod'

interface OpsInput {
  jobId: string
  task: 'seed_catalogue' | 'onboard_users' | 'rollout' | 'flagsmith_sync' | 'recompute_scores' | 'refresh_active' | 'refresh_analytics'
  payload: Record<string, unknown>
}

const userCountries = [
  { country: 'India', region: 'IN', language: 'hi-IN' },
  { country: 'United States', region: 'US', language: 'en-US' },
  { country: 'South Korea', region: 'KR', language: 'ko-KR' },
  { country: 'Japan', region: 'JP', language: 'ja-JP' },
  { country: 'France', region: 'FR', language: 'fr-FR' },
  { country: 'Spain', region: 'ES', language: 'es-ES' },
  { country: 'Brazil', region: 'BR', language: 'pt-BR' },
  { country: 'Mexico', region: 'MX', language: 'es-MX' },
]

export async function runOpsJob(input: OpsInput): Promise<Record<string, unknown>> {
  await db.updateTable('jobs').set({ status: 'running', updated_at: new Date() }).where('id', '=', input.jobId).execute()
  try {
    let result: Record<string, unknown>
    switch (input.task) {
      case 'seed_catalogue': result = await seedCatalogue(); break
      case 'onboard_users': result = await onboardUsers(input.payload); break
      case 'rollout': result = await rollout(input.payload); break
      case 'flagsmith_sync': result = await syncAllFlagsmithIdentities(); break
      case 'recompute_scores': result = await recomputeScores(); break
      case 'refresh_active': result = await refreshActiveUsers(); break
      case 'refresh_analytics': result = await refreshAnalytics(); break
    }
    await db.updateTable('jobs').set({ status: 'completed', result, updated_at: new Date() }).where('id', '=', input.jobId).execute()
    return result
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown job error'
    await db.updateTable('jobs').set({ status: 'failed', error: message, updated_at: new Date() }).where('id', '=', input.jobId).execute()
    throw error
  }
}

async function refreshActiveUsers() {
  const updated = await db.updateTable('users')
    .set({
      is_active: sql<boolean>`COALESCE(last_login_at >= ${new Date(Date.now() - config.ACTIVE_WINDOW_DAYS * 86400000)}, false)`,
    })
    .executeTakeFirst()
  const sync = await syncAllFlagsmithIdentities()
  return { updated: Number(updated.numUpdatedRows), flagsmithSync: sync }
}

async function refreshAnalytics() {
  await sql`REFRESH MATERIALIZED VIEW CONCURRENTLY analytics_daily_rail`.execute(db)
  return { refreshed: true }
}

async function seedCatalogue() {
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
    is_upcoming: Boolean(item.release_date && item.release_date > new Date().toISOString().slice(0, 10)),
  }))
  for (let index = 0; index < records.length; index += 100) {
    await db.insertInto('catalogue_items').values(records.slice(index, index + 100))
      .onConflict((conflict) => conflict.column('item_key').doUpdateSet((eb) => ({
        title: eb.ref('excluded.title'),
        overview: eb.ref('excluded.overview'),
        release_date: eb.ref('excluded.release_date'),
        poster_url: eb.ref('excluded.poster_url'),
        backdrop_url: eb.ref('excluded.backdrop_url'),
        is_upcoming: eb.ref('excluded.is_upcoming'),
      }))).execute()
  }
  return { seeded: records.length }
}

function stableBucket(externalId: string): number {
  const digest = createHash('sha256').update(`${externalId}:${config.ROLLOUT_SALT}`).digest()
  return digest.readUInt32BE(0) % 100000 / 1000
}

function seededRandom(seed: number) {
  let state = seed >>> 0
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0
    return state / 0x100000000
  }
}

async function onboardUsers(payload: Record<string, unknown>) {
  const total = Number(payload.total ?? 6000)
  const active = Number(payload.active ?? 4000)
  const seed = Number(payload.seed ?? 2026)
  const activeWindowDays = Number(payload.activeWindowDays ?? config.ACTIVE_WINDOW_DAYS)
  if (!Number.isInteger(total) || total < 1 || !Number.isInteger(active) || active < 0 || active > total) {
    throw new Error('Invalid total/active counts')
  }
  const random = seededRandom(seed)
  const now = Date.now()
  const users = Array.from({ length: total }, (_, index) => {
    const country = userCountries[index % userCountries.length]
    const isActive = index < active
    const daysAgo = isActive ? random() * activeWindowDays : activeWindowDays + 1 + random() * 365
    const userId = `mock-user-${String(index + 1).padStart(6, '0')}`
    return {
      external_id: userId,
      name: `Viewer ${index + 1}`,
      email: null,
      country: country.country,
      region: country.region,
      language: country.language,
      device_type: (['mobile', 'tablet', 'desktop'] as const)[Math.floor(random() * 3)]!,
      last_login_at: new Date(now - daysAgo * 86400000),
      is_active: isActive,
      segment: 'outside' as const,
      bucket: stableBucket(userId),
      segment_assigned_at: null,
      genre_preference: [],
      is_admin: false,
    }
  })
  for (let index = 0; index < users.length; index += 250) {
    await db.insertInto('users').values(users.slice(index, index + 250))
      .onConflict((conflict) => conflict.column('external_id').doUpdateSet((eb) => ({
        name: eb.ref('excluded.name'),
        country: eb.ref('excluded.country'),
        region: eb.ref('excluded.region'),
        language: eb.ref('excluded.language'),
        device_type: eb.ref('excluded.device_type'),
        last_login_at: eb.ref('excluded.last_login_at'),
        is_active: eb.ref('excluded.is_active'),
        bucket: eb.ref('excluded.bucket'),
      }))).execute()
  }
  return { total, active, inactive: total - active }
}

async function rollout(payload: Record<string, unknown>) {
  const base = payload.base === 'active' ? 'active' : 'total'
  const treatmentPct = Number(payload.treatmentPct ?? 10)
  const controlPct = Number(payload.controlPct ?? 10)
  if (treatmentPct < 0 || controlPct < 0 || treatmentPct + controlPct > 100) throw new Error('Invalid rollout percentages')
  const [users, total] = await Promise.all([
    db.selectFrom('users').select(['id', 'bucket']).where('is_active', '=', true).execute(),
    db.selectFrom('users').select(({ fn }) => fn.countAll<number>().as('count')).executeTakeFirstOrThrow(),
  ])
  const basis = base === 'total' ? Number(total.count) : users.length
  const targetTreatment = Math.floor(basis * treatmentPct / 100)
  const targetControl = Math.floor(basis * controlPct / 100)
  const assignments = assignSegments(users, targetTreatment, targetControl)
  const counts = {
    treatment: [...assignments.values()].filter((segment) => segment === 'treatment').length,
    control: [...assignments.values()].filter((segment) => segment === 'control').length,
    outside: Number(total.count) - [...assignments.values()].filter((segment) => segment !== 'outside').length,
  }
  if (payload.dryRun === true) return { ...counts, dryRun: true }
  await db.transaction().execute(async (trx) => {
    const treatmentIds = [...assignments].filter(([, segment]) => segment === 'treatment').map(([id]) => id)
    const controlIds = [...assignments].filter(([, segment]) => segment === 'control').map(([id]) => id)
    const outsideIds = [...assignments].filter(([, segment]) => segment === 'outside').map(([id]) => id)
    for (const [ids, segment] of [
      [treatmentIds, 'treatment'],
      [controlIds, 'control'],
      [outsideIds, 'outside'],
    ] as const) {
      if (ids.length) {
        await trx.updateTable('users').set({ segment, segment_assigned_at: new Date() })
          .where('id', 'in', ids).execute()
      }
    }
    await trx.updateTable('users').set({ segment: 'outside', segment_assigned_at: new Date() })
      .where('is_active', '=', false).execute()
    await trx.insertInto('experiment_config_audit').values({
      actor: 'ops-rollout',
      old_config: {},
      new_config: { base, treatmentPct, controlPct, treatmentCount: [...assignments.values()].filter((item) => item === 'treatment').length, controlCount: [...assignments.values()].filter((item) => item === 'control').length },
    }).execute()
  })
  const sync = await syncAllFlagsmithIdentities()
  return { ...counts, flagsmithSync: sync }
}

async function syncAllFlagsmithIdentities() {
  if (!config.FLAGSMITH_ENVIRONMENT_KEY) {
    return { total: 0, succeeded: 0, failed: 0, skipped: true }
  }
  const users = await db.selectFrom('users').selectAll().execute()
  let next = 0
  let succeeded = 0
  let failed = 0
  const workers = Array.from({ length: Math.min(20, users.length) }, async () => {
    while (next < users.length) {
      const user = users[next++]
      if (!user) continue
      for (let attempt = 0; attempt < 3; attempt += 1) {
        try {
          await syncFlagsmithIdentity({
            userId: user.external_id,
            segment: user.segment,
            country: user.country,
            region: user.region,
            lastLogin: user.last_login_at?.toISOString() ?? null,
            isActive: user.is_active,
            genrePreference: user.genre_preference,
          })
          succeeded += 1
          break
        } catch (error) {
          if (attempt === 2) {
            failed += 1
            console.error(JSON.stringify({ event: 'flagsmith_sync_failed', error: error instanceof Error ? error.message : 'unknown' }))
          } else {
            await new Promise((resolve) => setTimeout(resolve, 200 * 2 ** attempt + randomInt(100)))
          }
        }
      }
    }
  })
  await Promise.all(workers)
  return { total: users.length, succeeded, failed }
}

async function recomputeScores() {
  const configRow = await db.selectFrom('experiment_config').select('value').where('key', '=', 'personalization').executeTakeFirst()
  const settings = z.object({
    weights: z.record(z.string(), z.number()),
    halfLifeDays: z.number().positive(),
    minVoteCount: z.number().int().nonnegative(),
    minRating: z.number().min(0).max(10),
    popularityWeight: z.number(),
    ratingWeight: z.number(),
    genreWeight: z.number(),
    countryWeight: z.number(),
    repeatClickPenalty: z.number().nonnegative(),
  }).parse(configRow?.value)
  await db.deleteFrom('user_item_scores').where('user_id', 'in',
    db.selectFrom('users').select('id').where('segment', '=', 'treatment')).execute()
  await db.deleteFrom('user_genre_affinity').where('user_id', 'in',
    db.selectFrom('users').select('id').where('segment', '=', 'treatment')).execute()
  await db.deleteFrom('user_country_affinity').where('user_id', 'in',
    db.selectFrom('users').select('id').where('segment', '=', 'treatment')).execute()
  const weights = JSON.stringify(settings.weights)
  await sql`
    INSERT INTO user_genre_affinity(user_id,genre_id,score)
    SELECT e.user_id, genre_id,
      SUM(COALESCE((${weights}::jsonb ->> e.event_type)::float8,0)
        * exp(-ln(2) * greatest(0, extract(epoch from (now()-e.occurred_at))/86400) / ${settings.halfLifeDays})) AS score
    FROM events e JOIN users u ON u.id=e.user_id AND u.segment='treatment'
    CROSS JOIN LATERAL unnest(e.genre_ids) AS genre_id
    GROUP BY e.user_id,genre_id
    ON CONFLICT(user_id,genre_id) DO UPDATE SET score=EXCLUDED.score
  `.execute(db)
  await sql`
    INSERT INTO user_country_affinity(user_id,region,score)
    SELECT e.user_id, ci.region,
      SUM(COALESCE((${weights}::jsonb ->> e.event_type)::float8,0)
        * exp(-ln(2) * greatest(0, extract(epoch from (now()-e.occurred_at))/86400) / ${settings.halfLifeDays})) AS score
    FROM events e JOIN users u ON u.id=e.user_id AND u.segment='treatment'
    JOIN catalogue_items ci ON ci.item_key=e.item_key
    GROUP BY e.user_id,ci.region
    ON CONFLICT(user_id,region) DO UPDATE SET score=EXCLUDED.score
  `.execute(db)
  await sql`
    WITH signals AS (
      SELECT e.user_id,e.item_key,
        SUM(COALESCE((${weights}::jsonb ->> e.event_type)::float8,0)
          * exp(-ln(2) * greatest(0, extract(epoch from (now()-e.occurred_at))/86400) / ${settings.halfLifeDays})) AS signal_score,
        count(*) FILTER (WHERE e.event_type='tile_click') AS click_count
      FROM events e JOIN users u ON u.id=e.user_id AND u.segment='treatment'
      WHERE e.item_key IS NOT NULL GROUP BY e.user_id,e.item_key
    )
    INSERT INTO user_item_scores(user_id,item_key,score)
    SELECT u.id,ci.item_key,
      (COALESCE(s.signal_score,0) / (1 + COALESCE(s.click_count,0) * ${settings.repeatClickPenalty}::float8))
      + COALESCE(ga.score,0) * ${settings.genreWeight}
      + COALESCE(ca.score,0) * ${settings.countryWeight}
      + ln(1 + greatest(ci.popularity,0)) * ${settings.popularityWeight}
      + CASE WHEN ci.vote_count >= ${settings.minVoteCount} THEN ci.vote_average * ${settings.ratingWeight} ELSE 0 END
    FROM users u CROSS JOIN catalogue_items ci
    LEFT JOIN signals s ON s.user_id=u.id AND s.item_key=ci.item_key
    LEFT JOIN LATERAL (
      SELECT AVG(score) AS score FROM user_genre_affinity
      WHERE user_id=u.id AND genre_id=ANY(ci.genre_ids)
    ) ga ON true
    LEFT JOIN user_country_affinity ca ON ca.user_id=u.id AND ca.region=ci.region
    WHERE u.segment='treatment'
    ON CONFLICT(user_id,item_key) DO UPDATE SET score=EXCLUDED.score
  `.execute(db)
  await db.deleteFrom('user_rail_ranking').where('user_id', 'in',
    db.selectFrom('users').select('id').where('segment', '=', 'treatment')).execute()
  await sql`
    INSERT INTO user_rail_ranking(user_id,rail_id,score)
    SELECT u.id,r.rail_id,
      CASE WHEN r.filter->>'explore'='true'
        THEN COALESCE(AVG(1/(1+uis.score)),0)
        ELSE COALESCE(AVG(uis.score),0) END
    FROM users u CROSS JOIN rails_config r
    LEFT JOIN user_item_scores uis ON uis.user_id=u.id
    WHERE u.segment='treatment' AND r.kind='dynamic' AND r.enabled
    GROUP BY u.id,r.rail_id,r.filter
    ON CONFLICT(user_id,rail_id) DO UPDATE SET score=EXCLUDED.score,ranked_at=now()
  `.execute(db)
  await db.deleteFrom('dirty_users').execute()
  return { recomputed: true }
}

export async function opsHandler(event: OpsInput) {
  return runOpsJob(event)
}
