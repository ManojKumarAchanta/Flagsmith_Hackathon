import Fastify, { type FastifyInstance, type FastifyRequest } from 'fastify'
import cors from '@fastify/cors'
import helmet from '@fastify/helmet'
import jwt from '@fastify/jwt'
import rateLimit from '@fastify/rate-limit'
import swagger from '@fastify/swagger'
import swaggerUi from '@fastify/swagger-ui'
import { timingSafeEqual, randomUUID } from 'node:crypto'
import { z } from 'zod'
import { sql } from 'kysely'
import { config } from './config.js'
import { db } from './db.js'
import type { Segment } from './schema.js'
import { checkFlagsmith, syncFlagsmithIdentity } from './flagsmith.js'
import { saveEvent, engagementSummary, type MetricEventInput } from './metrics.js'
import { twoProportionTest, welchTest } from './analytics-math.js'
import { runOpsJob } from './ops.js'
import { stableBucket } from './services/ops/seed.service.js'
import { hashPassword, verifyPassword } from './utils/password.js'

declare module 'fastify' {
  interface FastifyInstance {
    authenticate: (request: FastifyRequest) => Promise<void>
  }
}

const eventSchema = z.object({
  eventId: z.string().uuid(),
  timestamp: z.string().datetime(),
  userId: z.string().min(1),
  sessionId: z.string().uuid(),
  segment: z.enum(['treatment', 'control', 'outside']).optional(),
  country: z.string().optional(),
  region: z.string().optional(),
  deviceType: z.enum(['mobile', 'tablet', 'desktop']),
  eventType: z.enum([
    'session_start', 'session_end', 'page_view', 'rail_impression', 'tile_impression',
    'tile_click', 'tile_hover', 'rail_scroll', 'rail_arrow_click', 'detail_open',
    'detail_close', 'search', 'genre_selected', 'genre_popup_dismissed', 'login',
  ]),
  railId: z.string().optional(),
  railTitle: z.string().optional(),
  railPosition: z.number().int().nonnegative().optional(),
  tilePosition: z.number().int().nonnegative().optional(),
  itemKey: z.string().optional(),
  mediaType: z.enum(['movie', 'tv']).optional(),
  genreIds: z.array(z.number().int()).default([]),
  metadata: z.record(z.string(), z.union([z.string(), z.number(), z.boolean()])).optional(),
})
const eventBatchSchema = z.object({ events: z.array(eventSchema).min(1).max(500) })
const loginSchema = z.object({
  externalId: z.string().min(1).max(128),
  password: z.string().min(1).max(128).optional(),
})
const signupSchema = z.object({
  externalId: z.string().min(3).max(128).regex(/^[a-zA-Z0-9._-]+$/, 'Only letters, numbers, ., _, - allowed').optional(),
  name: z.string().trim().min(1).max(120),
  email: z.string().trim().email().max(254).optional(),
  password: z.string().min(6).max(128),
  country: z.string().trim().min(2).max(80).default('India'),
  region: z.string().trim().length(2).default('IN'),
  language: z.string().trim().min(2).max(16).default('en-US'),
  deviceType: z.enum(['mobile', 'tablet', 'desktop']).default('desktop'),
})
const preferencesSchema = z.object({ genrePreference: z.array(z.string().max(64)).max(20) })
const locationSchema = z.object({
  country: z.string().trim().min(2).max(80),
  region: z.string().trim().length(2),
  language: z.string().trim().min(2).max(16).optional(),
})
const rolloutSchema = z.object({
  base: z.enum(['total', 'active']).default('total'),
  treatmentPct: z.number().min(0).max(100),
  controlPct: z.number().min(0).max(100),
  dryRun: z.boolean().default(false),
}).refine((value) => value.treatmentPct + value.controlPct <= 100, 'Combined allocation cannot exceed 100%')

const constantTimeEqual = (expected: string, header: string | string[] | undefined): boolean => {
  if (!header || Array.isArray(header)) return false
  const provided = header
  const expectedBuffer = Buffer.from(expected)
  const providedBuffer = Buffer.from(provided)
  return expectedBuffer.length === providedBuffer.length && timingSafeEqual(expectedBuffer, providedBuffer)
}

const integerArray = (values: number[]) => sql<number[]>`ARRAY[${sql.join(values)}]::integer[]`

export async function buildApp(): Promise<FastifyInstance> {
  const app = Fastify({
    logger: {
      level: config.NODE_ENV === 'production' ? 'info' : 'warn',
      redact: ['req.headers.authorization', 'req.headers.x-admin-key', 'req.headers.x-origin-verify'],
    },
    logController: new Fastify.LogController({ disableRequestLogging: true }),
    genReqId: () => randomUUID(),
  })
  await app.register(helmet)
  if (config.APP_ORIGIN) {
    await app.register(cors, {
      origin: config.APP_ORIGIN,
      methods: ['GET', 'POST', 'PATCH', 'OPTIONS'],
      allowedHeaders: ['Authorization', 'Content-Type', 'X-Admin-Key', 'X-Origin-Verify'],
    })
  }
  await app.register(rateLimit, { global: false })
  await app.register(jwt, { secret: config.JWT_SECRET })
  await app.register(swagger, {
    openapi: { info: { title: 'ZUVIRA API', version: '1.0.0' } },
  })
  await app.register(swaggerUi, {
    routePrefix: '/svc/docs',
    ...(process.env.LAMBDA_TASK_ROOT
      ? { baseDir: `${process.env.LAMBDA_TASK_ROOT}/static` }
      : {}),
  })

  app.addHook('onRequest', async (request, reply) => {
    if (config.ORIGIN_VERIFY_REQUIRED === 'true'
      && !constantTimeEqual(config.ORIGIN_VERIFY_SECRET, request.headers['x-origin-verify'])) {
      return reply.code(403).send({ error: 'Forbidden' })
    }
  })
  app.decorate('authenticate', async (request: FastifyRequest) => {
    await request.jwtVerify()
  })
  const authenticated = { preHandler: [app.authenticate] }
  const requireAdmin = async (request: FastifyRequest, reply: { code: (status: number) => { send: (body: unknown) => unknown } }) => {
    if (!constantTimeEqual(config.ADMIN_KEY, request.headers['x-admin-key'])) {
      return reply.code(403).send({ error: 'Forbidden' })
    }
  }
  const analyticsGuard = async (request: FastifyRequest, reply: { code: (status: number) => { send: (body: unknown) => unknown } }) => {
    if (constantTimeEqual(config.ADMIN_KEY, request.headers['x-admin-key'])) return
    try {
      await request.jwtVerify()
      const user = await db.selectFrom('users').select('is_admin')
        .where('id', '=', (request.user as { sub: string }).sub).executeTakeFirst()
      if (user?.is_admin) return
    } catch {
      return reply.code(401).send({ error: 'Unauthorized' })
    }
    return reply.code(403).send({ error: 'Forbidden' })
  }

  app.get('/svc/v1/health', async () => {
    await db.selectNoFrom((eb) => eb.val(1).as('ok')).executeTakeFirst()
    let flagsmith: 'ok' | 'not_configured' | 'unavailable' = 'not_configured'
    try {
      flagsmith = await checkFlagsmith()
    } catch {
      flagsmith = 'unavailable'
    }
    return { status: flagsmith === 'unavailable' ? 'degraded' : 'ok', database: 'ok', flagsmith, version: process.env.GIT_SHA ?? 'dev' }
  })
  app.get('/svc/v1/ready', async (_request, reply) => {
    try {
      await db.selectNoFrom((eb) => eb.val(1).as('ok')).executeTakeFirst()
      return { status: 'ready' }
    } catch {
      return reply.code(503).send({ status: 'not_ready' })
    }
  })
  app.get('/svc/v1/version', async () => ({ version: process.env.GIT_SHA ?? 'dev' }))

  app.post('/svc/v1/auth/signup', { config: { rateLimit: { max: 10, timeWindow: '1 minute' } } }, async (request, reply) => {
    const parsed = signupSchema.safeParse(request.body)
    if (!parsed.success) return reply.code(400).send({ error: parsed.error.flatten() })

    const externalId = parsed.data.externalId?.trim() || `user-${randomUUID().slice(0, 8)}`
    const normalizedEmail = parsed.data.email?.trim().toLowerCase() || null
    const existing = await db.selectFrom('users').select('id').where('external_id', '=', externalId).executeTakeFirst()
    if (existing) return reply.code(409).send({ error: 'User ID already exists' })
    if (normalizedEmail) {
      const existingEmail = await db.selectFrom('users').select('id').where('email', '=', normalizedEmail).executeTakeFirst()
      if (existingEmail) return reply.code(409).send({ error: 'Email already exists' })
    }

    const now = new Date()
    const lastLogin = now.toISOString()
    const passwordHash = hashPassword(parsed.data.password)
    const createdUser = await db.insertInto('users').values({
      external_id: externalId,
      name: parsed.data.name,
      email: normalizedEmail,
      country: parsed.data.country,
      region: parsed.data.region.toUpperCase(),
      language: parsed.data.language,
      device_type: parsed.data.deviceType,
      last_login_at: now,
      is_active: true,
      segment: 'outside',
      bucket: stableBucket(externalId),
      segment_assigned_at: null,
      genre_preference: [],
      is_admin: false,
      password_hash: passwordHash,
    }).returningAll().executeTakeFirstOrThrow()

    const sessionId = randomUUID()
    await db.insertInto('sessions').values({
      session_id: sessionId, user_id: createdUser.id, segment: createdUser.segment,
      started_at: now, ended_at: null, active_seconds: 0, device_type: createdUser.device_type,
    }).execute()
    await syncFlagsmithIdentity({
      userId: createdUser.external_id, segment: createdUser.segment,
      country: createdUser.country, region: createdUser.region,
      lastLogin, isActive: true, genrePreference: createdUser.genre_preference,
    }).catch((error: unknown) => request.log.warn({ err: error }, 'Flagsmith identity sync failed'))

    const token = await reply.jwtSign({ sub: createdUser.id, sessionId }, { expiresIn: '12h' })
    return reply.code(201).send({
      token,
      user: {
        userId: createdUser.external_id, name: createdUser.name, country: createdUser.country,
        region: createdUser.region, language: createdUser.language, segment: createdUser.segment,
        lastLogin, isActive: true, genrePreference: createdUser.genre_preference,
      },
      sessionId,
    })
  })

  app.post('/svc/v1/auth/login', {
    config: {
      rateLimit: {
        max: 10,
        timeWindow: '1 minute',
        allowList: (request: FastifyRequest) => constantTimeEqual(config.ADMIN_KEY, request.headers['x-admin-key']),
      },
    },
  }, async (request, reply) => {
    const parsed = loginSchema.safeParse(request.body)
    if (!parsed.success) return reply.code(400).send({ error: parsed.error.flatten() })
    const user = await db.selectFrom('users').selectAll().where('external_id', '=', parsed.data.externalId).executeTakeFirst()
    if (!user) return reply.code(401).send({ error: 'Invalid externalId or password' })
    if (user.password_hash) {
      if (!parsed.data.password || !verifyPassword(parsed.data.password, user.password_hash)) {
        return reply.code(401).send({ error: 'Invalid externalId or password' })
      }
    }

    const now = new Date()
    const isActive = true
    const lastLogin = now.toISOString()
    const updatedUser = await db.updateTable('users').set({
      last_login_at: now,
      is_active: isActive,
    }).where('id', '=', user.id).returningAll().executeTakeFirstOrThrow()
    const sessionId = randomUUID()
    await db.insertInto('sessions').values({
      session_id: sessionId, user_id: user.id, segment: user.segment,
      started_at: now, ended_at: null, active_seconds: 0, device_type: user.device_type,
    }).execute()
    const flagsmithSegment = await syncFlagsmithIdentity({
      userId: updatedUser.external_id, segment: updatedUser.segment,
      country: updatedUser.country, region: updatedUser.region,
      lastLogin, isActive, genrePreference: updatedUser.genre_preference,
    }, { includeSegmentTrait: false }).catch((error: unknown) => {
      request.log.warn({ err: error }, 'Flagsmith identity sync failed')
      return null
    })
    const effectiveSegment = flagsmithSegment ?? updatedUser.segment
    if (flagsmithSegment && flagsmithSegment !== updatedUser.segment) {
      await db.updateTable('users').set({ segment: flagsmithSegment, segment_assigned_at: now }).where('id', '=', updatedUser.id).execute()
      await db.updateTable('sessions').set({ segment: flagsmithSegment }).where('session_id', '=', sessionId).execute()
    }
    const token = await reply.jwtSign({ sub: updatedUser.id, sessionId }, { expiresIn: '12h' })
    if (effectiveSegment !== 'outside') {
      await saveEvent({
        eventId: randomUUID(), timestamp: now.toISOString(), userId: updatedUser.external_id,
        sessionId, deviceType: updatedUser.device_type, eventType: 'login', genreIds: [],
      }, { id: updatedUser.id, segment: effectiveSegment, country: updatedUser.country, region: updatedUser.region })
    }
    return {
      token,
      user: {
        userId: updatedUser.external_id, name: updatedUser.name, country: updatedUser.country,
        region: updatedUser.region, language: updatedUser.language, segment: effectiveSegment,
        lastLogin, isActive, genrePreference: updatedUser.genre_preference,
      },
      sessionId,
    }
  })

  app.get('/svc/v1/users/me', authenticated, async (request, reply) => {
    const userId = (request.user as { sub: string }).sub
    const user = await db.selectFrom('users').selectAll().where('id', '=', userId).executeTakeFirst()
    if (!user) return reply.code(404).send({ error: 'User not found' })
    return {
      userId: user.external_id, name: user.name, country: user.country, region: user.region,
      language: user.language, segment: user.segment, lastLogin: user.last_login_at,
      isActive: user.is_active, genrePreference: user.genre_preference,
    }
  })

  app.patch('/svc/v1/users/me/preferences', authenticated, async (request, reply) => {
    const parsed = preferencesSchema.safeParse(request.body)
    if (!parsed.success) return reply.code(400).send({ error: parsed.error.flatten() })
    const userId = (request.user as { sub: string }).sub
    const user = await db.updateTable('users').set({ genre_preference: parsed.data.genrePreference })
      .where('id', '=', userId).returningAll().executeTakeFirst()
    if (!user) return reply.code(404).send({ error: 'User not found' })
    await syncFlagsmithIdentity({
      userId: user.external_id, segment: user.segment, country: user.country, region: user.region,
      lastLogin: user.last_login_at?.toISOString() ?? null, isActive: user.is_active,
      genrePreference: user.genre_preference,
    }).catch((error: unknown) => request.log.warn({ err: error }, 'Flagsmith preference sync failed'))
    return { genrePreference: user.genre_preference }
  })

  app.patch('/svc/v1/users/me/location', authenticated, async (request, reply) => {
    const parsed = locationSchema.safeParse(request.body)
    if (!parsed.success) return reply.code(400).send({ error: parsed.error.flatten() })
    const userId = (request.user as { sub: string }).sub
    const updateValues: { country: string; region: string; language?: string } = {
      country: parsed.data.country,
      region: parsed.data.region.toUpperCase(),
    }
    if (parsed.data.language) updateValues.language = parsed.data.language
    const user = await db.updateTable('users').set(updateValues)
      .where('id', '=', userId).returningAll().executeTakeFirst()
    if (!user) return reply.code(404).send({ error: 'User not found' })
    await syncFlagsmithIdentity({
      userId: user.external_id, segment: user.segment, country: user.country, region: user.region,
      lastLogin: user.last_login_at?.toISOString() ?? null, isActive: user.is_active,
      genrePreference: user.genre_preference,
    }).catch((error: unknown) => request.log.warn({ err: error }, 'Flagsmith location sync failed'))
    return { country: user.country, region: user.region, language: user.language }
  })

  app.get('/svc/v1/catalogue/items', async (request) => {
    const query = z.object({
      region: z.string().length(2).optional(),
      mediaType: z.enum(['movie', 'tv']).optional(),
      limit: z.coerce.number().int().min(1).max(100).default(50),
    }).parse(request.query)
    let items = db.selectFrom('catalogue_items').selectAll().orderBy('popularity', 'desc').limit(query.limit)
    if (query.region) items = items.where('region', '=', query.region)
    if (query.mediaType) items = items.where('media_type', '=', query.mediaType)
    return { items: await items.execute() }
  })
  app.get<{ Params: { itemKey: string } }>('/svc/v1/catalogue/items/:itemKey', async (request, reply) => {
    const item = await db.selectFrom('catalogue_items').selectAll().where('item_key', '=', request.params.itemKey).executeTakeFirst()
    return item ? item : reply.code(404).send({ error: 'Catalogue item not found' })
  })

  app.get('/svc/v1/home', authenticated, async (request, reply) => {
    const userId = (request.user as { sub: string }).sub
    const user = await db.selectFrom('users').selectAll().where('id', '=', userId).executeTakeFirst()
    if (!user) return reply.code(404).send({ error: 'User not found' })
    const visibleSegments = sql<Segment[]>`ARRAY[${user.segment}]::segment[]`
    const railRows = await db.selectFrom('rails_config').selectAll().where('enabled', '=', true)
      .where((eb) => eb('visible_segments', '@>', visibleSegments)).orderBy('order').execute()
    if (user.segment === 'treatment') {
      const rankings = await db.selectFrom('user_rail_ranking').select(['rail_id', 'score'])
        .where('user_id', '=', user.id).execute()
      const scoreByRail = new Map(rankings.map((row) => [row.rail_id, row.score]))
      const dynamicRails = railRows.filter((rail) => rail.kind === 'dynamic' && !rail.pinned)
        .sort((a, b) => (scoreByRail.get(b.rail_id) ?? 0) - (scoreByRail.get(a.rail_id) ?? 0))
      let nextDynamic = 0
      railRows.forEach((rail, index) => {
        if (rail.kind === 'dynamic' && !rail.pinned) {
          const rankedRail = dynamicRails[nextDynamic]
          if (rankedRail) railRows[index] = rankedRail
          nextDynamic += 1
        }
      })
    }
    const personalizationRow = await db.selectFrom('experiment_config').select('value')
      .where('key', '=', 'personalization').executeTakeFirst()
    const personalization = personalizationRow?.value as {
      minVoteCount?: number
      minRating?: number
    } | undefined
    const output = []
    for (const [position, rail] of railRows.entries()) {
      const filter = rail.filter as { region?: string; mediaType?: 'movie' | 'tv'; genreIds?: number[]; orderBy?: 'popularity' | 'vote_average'; minVoteCount?: number }
      let itemsQuery = db.selectFrom('catalogue_items').selectAll()
      const isPersonal = rail.rail_id === 'made-for-you'
      const isExplore = rail.rail_id === 'off-the-radar'
      if (isPersonal && user.segment === 'treatment') {
        const scoreRows = await db.selectFrom('user_item_scores').select(['item_key', 'score'])
          .where('user_id', '=', user.id).orderBy('score', 'desc').limit(rail.limit).execute()
        if (!scoreRows.length) {
          const coldStart = await db.selectFrom('catalogue_items').selectAll().where('region', '=', user.region)
            .orderBy('popularity', 'desc').limit(rail.limit).execute()
          output.push({ railId: rail.rail_id, title: rail.title, position, items: coldStart.map((item, index) => ({ ...item, itemKey: item.item_key, position: index })) })
          continue
        }
        const scoreById = new Map(scoreRows.map((row) => [row.item_key, row.score]))
        const scoredItems = await db.selectFrom('catalogue_items').selectAll().where('item_key', 'in', scoreRows.map((row) => row.item_key).length ? scoreRows.map((row) => row.item_key) : [''])
          .execute()
        scoredItems.sort((a, b) => (scoreById.get(b.item_key) ?? 0) - (scoreById.get(a.item_key) ?? 0))
        output.push({ railId: rail.rail_id, title: rail.title, position, items: scoredItems.map((item, index) => ({ ...item, itemKey: item.item_key, position: index })) })
        continue
      }
      if (isExplore && user.segment === 'treatment') {
        const engagedGenres = await db.selectFrom('user_genre_affinity').select('genre_id').where('user_id', '=', user.id).execute()
        const genreIds = engagedGenres.map((row) => row.genre_id)
        itemsQuery = itemsQuery
          .where('vote_count', '>=', personalization?.minVoteCount ?? 10)
          .where('vote_average', '>=', personalization?.minRating ?? 7)
        if (genreIds.length) {
          const genreArray = integerArray(genreIds)
          itemsQuery = itemsQuery.where((eb) => eb.not(eb('genre_ids', '&&', genreArray)))
        }
        itemsQuery = itemsQuery.orderBy('vote_average', 'desc').orderBy('popularity', 'asc')
      } else {
        if (filter.region ?? (rail.rail_id.startsWith('popular-country') ? user.region : undefined)) {
          itemsQuery = itemsQuery.where('region', '=', filter.region ?? user.region)
        }
        if (filter.mediaType) itemsQuery = itemsQuery.where('media_type', '=', filter.mediaType)
        if (filter.genreIds?.length) {
          const genreArray = integerArray(filter.genreIds)
          itemsQuery = itemsQuery.where((eb) => eb('genre_ids', '&&', genreArray))
        }
        if (filter.minVoteCount) itemsQuery = itemsQuery.where('vote_count', '>=', filter.minVoteCount)
        itemsQuery = itemsQuery.orderBy(filter.orderBy ?? 'popularity', filter.orderBy === 'vote_average' ? 'desc' : 'desc')
      }
      const items = await itemsQuery.limit(rail.limit).execute()
      output.push({
        railId: rail.rail_id,
        title: rail.title.replace('{country}', user.country),
        position,
        items: items.map((item, index) => ({ ...item, itemKey: item.item_key, position: index })),
      })
    }
    return { segment: user.segment, rails: output }
  })

  app.post('/svc/v1/metrics/events', {
    preHandler: [app.authenticate],
    config: {
      rateLimit: {
        max: 60,
        timeWindow: '1 minute',
        allowList: (request: FastifyRequest) => constantTimeEqual(config.ADMIN_KEY, request.headers['x-admin-key']),
      },
    },
  }, async (request, reply) => {
    const parsed = eventBatchSchema.safeParse(request.body)
    if (!parsed.success) return reply.code(400).send({ error: parsed.error.flatten() })
    const userId = (request.user as { sub: string }).sub
    const tokenSessionId = (request.user as { sessionId: string }).sessionId
    const user = await db.selectFrom('users').select(['id', 'external_id', 'segment', 'country', 'region']).where('id', '=', userId).executeTakeFirst()
    if (!user) return reply.code(401).send({ error: 'Unauthorized' })
    if (user.segment === 'outside') return reply.code(202).send({ accepted: 0, dropped: parsed.data.events.length })
    let accepted = 0
    let dropped = 0
    for (const event of parsed.data.events as MetricEventInput[]) {
      if (event.userId !== user.external_id || event.sessionId !== tokenSessionId) {
        dropped += 1
        continue
      }
      if (await saveEvent(event, user)) accepted += 1
      else dropped += 1
    }
    return reply.code(202).send({ accepted, dropped })
  })

  const loadOverview = async () => {
    const [treatment, control] = await Promise.all([engagementSummary('treatment'), engagementSummary('control')])
    const treatmentSecondsPerUser = Number(treatment?.active_seconds ?? 0) / Math.max(Number(treatment?.users ?? 0), 1)
    const controlSecondsPerUser = Number(control?.active_seconds ?? 0) / Math.max(Number(control?.users ?? 0), 1)
    const treatmentSecondsPerSession = Number(treatment?.active_seconds ?? 0) / Math.max(Number(treatment?.sessions ?? 0), 1)
    const controlSecondsPerSession = Number(control?.active_seconds ?? 0) / Math.max(Number(control?.sessions ?? 0), 1)
    const treatmentCtr = Number(treatment?.impressions ?? 0)
      ? Number(treatment?.clicks ?? 0) / Number(treatment?.impressions)
      : null
    const controlCtr = Number(control?.impressions ?? 0)
      ? Number(control?.clicks ?? 0) / Number(control?.impressions)
      : null
    return {
      treatment, control, ctr: { treatment: treatmentCtr, control: controlCtr },
      engagementSecondsPerUser: { treatment: treatmentSecondsPerUser, control: controlSecondsPerUser },
      engagementSecondsPerSession: { treatment: treatmentSecondsPerSession, control: controlSecondsPerSession },
      upliftPercent: controlSecondsPerUser > 0
        ? (treatmentSecondsPerUser - controlSecondsPerUser) / controlSecondsPerUser * 100
        : null,
      upliftMultiple: controlSecondsPerUser > 0 ? treatmentSecondsPerUser / controlSecondsPerUser : null,
      targetMultiple: config.EXPERIMENT_TARGET_MULTIPLE,
    }
  }
  app.get('/svc/v1/analytics/overview', { preHandler: [analyticsGuard] }, loadOverview)
  app.get('/svc/v1/analytics/hypothesis', { preHandler: [analyticsGuard] }, async () => {
    const overview = await loadOverview()
    return {
      metric: 'engagementSecondsPerUser',
      targetMultiple: overview.targetMultiple,
      measuredMultiple: overview.upliftMultiple,
      passed: overview.upliftMultiple !== null && overview.upliftMultiple >= overview.targetMultiple,
      reason: overview.upliftMultiple === null ? 'Control engagement is zero or unavailable.' : null,
    }
  })
  app.get('/svc/v1/analytics/comparison', { preHandler: [analyticsGuard] }, async () => {
    const overview = await loadOverview()
    const engagement = await sql<{
      segment: 'treatment' | 'control'
      average: number | null
      variance: number | null
      count: string
    }>`SELECT segment, avg(active_seconds)::float8 AS average,
        var_samp(active_seconds)::float8 AS variance, count(*)::text AS count
      FROM (SELECT user_id,segment,sum(active_seconds)::float8 AS active_seconds
        FROM sessions WHERE segment IN ('treatment','control') GROUP BY user_id,segment) per_user
      GROUP BY segment`.execute(db)
    const bySegment = new Map(engagement.rows.map((row) => [row.segment, row]))
    return {
      ctr: twoProportionTest(
        Number(overview.treatment?.clicks ?? 0), Number(overview.treatment?.impressions ?? 0),
        Number(overview.control?.clicks ?? 0), Number(overview.control?.impressions ?? 0),
      ),
      engagementPerUser: welchTest(
        bySegment.get('treatment')?.average ?? 0,
        bySegment.get('treatment')?.variance ?? 0,
        Number(bySegment.get('treatment')?.count ?? 0),
        bySegment.get('control')?.average ?? 0,
        bySegment.get('control')?.variance ?? 0,
        Number(bySegment.get('control')?.count ?? 0),
      ),
    }
  })
  app.get('/svc/v1/analytics/by-rail', { preHandler: [analyticsGuard] }, async () => {
    const result = await sql`
      SELECT rail_id,segment,country,sum(impressions)::bigint AS impressions,
        sum(clicks)::bigint AS clicks,
        CASE WHEN sum(impressions)=0 THEN NULL ELSE sum(clicks)::float8/sum(impressions) END AS ctr,
        sum(detail_opens)::bigint AS detail_opens
      FROM analytics_daily_rail GROUP BY rail_id,segment,country ORDER BY rail_id,segment,country
    `.execute(db)
    return { rows: result.rows }
  })
  app.get('/svc/v1/analytics/by-country', { preHandler: [analyticsGuard] }, async () => {
    const result = await sql`
      SELECT country,segment,count(*)::bigint AS events,
        count(*) FILTER (WHERE event_type='tile_impression')::bigint AS impressions,
        count(*) FILTER (WHERE event_type='tile_click')::bigint AS clicks
      FROM events GROUP BY country,segment ORDER BY country,segment
    `.execute(db)
    return { rows: result.rows }
  })
  app.get('/svc/v1/analytics/by-content', { preHandler: [analyticsGuard] }, async () => {
    const result = await sql`
      SELECT genre_id,media_type,segment,count(*)::bigint AS events,
        count(*) FILTER (WHERE event_type='tile_click')::bigint AS clicks
      FROM events CROSS JOIN LATERAL unnest(genre_ids) AS genre_id
      GROUP BY genre_id,media_type,segment ORDER BY genre_id,media_type,segment
    `.execute(db)
    return { rows: result.rows }
  })
  app.get('/svc/v1/analytics/timeseries', { preHandler: [analyticsGuard] }, async (request, reply) => {
    const parsed = z.object({
      granularity: z.enum(['hour', 'day']).default('day'),
      from: z.string().datetime().optional(),
      to: z.string().datetime().optional(),
    }).safeParse(request.query)
    if (!parsed.success) return reply.code(400).send({ error: parsed.error.flatten() })
    const result = await sql`
      SELECT date_trunc(${parsed.data.granularity},occurred_at) AS bucket,segment,count(*)::bigint AS events,
        count(*) FILTER (WHERE event_type='tile_click')::bigint AS clicks,
        count(*) FILTER (WHERE event_type='tile_impression')::bigint AS impressions
      FROM events
      WHERE (${parsed.data.from ?? null}::timestamptz IS NULL OR occurred_at >= ${parsed.data.from ?? null})
        AND (${parsed.data.to ?? null}::timestamptz IS NULL OR occurred_at < ${parsed.data.to ?? null})
      GROUP BY bucket,segment ORDER BY bucket,segment
    `.execute(db)
    return { rows: result.rows }
  })
  app.get('/svc/v1/analytics/funnel', { preHandler: [analyticsGuard] }, async () => {
    const result = await sql`
      SELECT segment,event_type,count(*)::bigint AS count FROM events
      WHERE event_type IN ('tile_impression','tile_hover','tile_click','detail_open')
      GROUP BY segment,event_type ORDER BY segment,event_type
    `.execute(db)
    return { rows: result.rows }
  })
  app.get('/svc/v1/analytics/rollout-status', { preHandler: [analyticsGuard] }, async () => {
    const [segments, sync] = await Promise.all([
      sql`SELECT segment,count(*)::bigint AS users,
        count(*) FILTER (WHERE is_active)::bigint AS active_users,
        count(*) FILTER (WHERE NOT is_active)::bigint AS inactive_users
        FROM users GROUP BY segment ORDER BY segment`.execute(db),
      db.selectFrom('jobs').select(['status', 'result', 'error', 'updated_at'])
        .where('task', '=', 'flagsmith_sync').orderBy('updated_at', 'desc').limit(1).executeTakeFirst(),
    ])
    return { segments: segments.rows, lastFlagsmithSync: sync ?? null }
  })
  app.get('/svc/v1/analytics/export.csv', { preHandler: [analyticsGuard] }, async (_request, reply) => {
    const rows = await db.selectFrom('events').select([
      'event_id', 'user_id', 'session_id', 'segment', 'event_type', 'rail_id',
      'rail_position', 'tile_position', 'item_key', 'country', 'region', 'occurred_at',
    ]).orderBy('occurred_at', 'desc').limit(100000).execute()
    const fields = ['event_id', 'user_id', 'session_id', 'segment', 'event_type', 'rail_id', 'rail_position', 'tile_position', 'item_key', 'country', 'region', 'occurred_at'] as const
    const escapeCsv = (value: unknown) => `"${String(value ?? '').replaceAll('"', '""')}"`
    const csv = [fields.join(','), ...rows.map((row) => fields.map((field) => escapeCsv(row[field])).join(','))].join('\n')
    return reply.type('text/csv; charset=utf-8').header('content-disposition', 'attachment; filename="zuvira-events.csv"').send(csv)
  })

  app.post('/svc/v1/admin/jobs', { preHandler: [requireAdmin] }, async (request, reply) => {
    const body = z.object({ task: z.enum(['seed_catalogue', 'onboard_users', 'rollout', 'flagsmith_sync', 'recompute_scores', 'refresh_active', 'refresh_analytics']), payload: z.record(z.string(), z.unknown()).default({}) }).safeParse(request.body)
    if (!body.success) return reply.code(400).send({ error: body.error.flatten() })
    return reply.code(202).send({ jobId: await enqueueOpsJob(body.data.task, body.data.payload, request) })
  })
  app.get<{ Params: { jobId: string } }>('/svc/v1/admin/jobs/:jobId', { preHandler: [requireAdmin] }, async (request, reply) => {
    const job = await db.selectFrom('jobs').selectAll().where('id', '=', request.params.jobId).executeTakeFirst()
    return job ? job : reply.code(404).send({ error: 'Job not found' })
  })
  app.post('/svc/v1/admin/rollout', { preHandler: [requireAdmin] }, async (request, reply) => {
    const parsed = rolloutSchema.safeParse(request.body)
    if (!parsed.success) return reply.code(400).send({ error: parsed.error.flatten() })
    if (parsed.data.dryRun) return { dryRun: true, ...(await previewRollout(parsed.data)) }
    return reply.code(202).send({
      jobId: await enqueueOpsJob('rollout', parsed.data, request),
    })
  })
  app.post('/svc/v1/admin/seed/catalogue', { preHandler: [requireAdmin] }, async (request, reply) => {
    return reply.code(202).send({ jobId: await enqueueOpsJob('seed_catalogue', {}, request) })
  })
  app.post('/svc/v1/admin/onboard/users', { preHandler: [requireAdmin] }, async (request, reply) => {
    const body = z.object({
      total: z.number().int().positive().default(6000),
      active: z.number().int().nonnegative().default(4000),
      seed: z.number().int().default(2026),
      activeWindowDays: z.number().positive().default(config.ACTIVE_WINDOW_DAYS),
      flush: z.boolean().default(false),
    }).refine((value) => value.active <= value.total, 'active cannot exceed total').safeParse(request.body ?? {})
    if (!body.success) return reply.code(400).send({ error: body.error.flatten() })
    return reply.code(202).send({ jobId: await enqueueOpsJob('onboard_users', body.data, request) })
  })
  app.post('/svc/v1/admin/recompute-scores', { preHandler: [requireAdmin] }, async (request, reply) => {
    return reply.code(202).send({ jobId: await enqueueOpsJob('recompute_scores', {}, request) })
  })
  app.post('/svc/v1/admin/flagsmith/sync', { preHandler: [requireAdmin] }, async (request, reply) => {
    return reply.code(202).send({ jobId: await enqueueOpsJob('flagsmith_sync', {}, request) })
  })
  app.get<{ Params: { userId: string } }>('/svc/v1/admin/personalization/:userId/explain', { preHandler: [requireAdmin] }, async (request, reply) => {
    const user = await db.selectFrom('users').select(['id', 'external_id', 'segment']).where('external_id', '=', request.params.userId).executeTakeFirst()
    if (!user) return reply.code(404).send({ error: 'User not found' })
    const scores = await db.selectFrom('user_item_scores').innerJoin('catalogue_items', 'catalogue_items.item_key', 'user_item_scores.item_key')
      .select(['catalogue_items.item_key', 'catalogue_items.title', 'user_item_scores.score'])
      .where('user_item_scores.user_id', '=', user.id).orderBy('score', 'desc').limit(20).execute()
    return { userId: user.external_id, segment: user.segment, scores }
  })

  app.get('/svc/v1/admin/users', { preHandler: [requireAdmin] }, async (request, reply) => {
    const parsed = z.object({
      page: z.coerce.number().int().min(1).default(1),
      limit: z.coerce.number().int().min(1).max(100).default(25),
      segment: z.enum(['treatment', 'control', 'outside']).optional(),
      isActive: z.enum(['true', 'false']).optional(),
      region: z.string().length(2).optional(),
      search: z.string().max(128).optional(),
    }).safeParse(request.query)
    if (!parsed.success) return reply.code(400).send({ error: parsed.error.flatten() })

    const { page, limit, segment, isActive, region, search } = parsed.data
    const offset = (page - 1) * limit
    const searchTerm = search?.trim() ? `%${search.trim()}%` : null

    const applyFilters = <T extends ReturnType<typeof db.selectFrom<'users'>>>(query: T) => {
      let filtered = query
      if (segment) filtered = filtered.where('segment', '=', segment) as T
      if (isActive !== undefined) filtered = filtered.where('is_active', '=', isActive === 'true') as T
      if (region) filtered = filtered.where('region', '=', region.toUpperCase()) as T
      if (searchTerm) {
        filtered = filtered.where((eb) => eb.or([
          eb('external_id', 'ilike', searchTerm),
          eb('name', 'ilike', searchTerm),
        ])) as T
      }
      return filtered
    }

    const [users, countRow, summaryResult] = await Promise.all([
      applyFilters(db.selectFrom('users'))
        .selectAll()
        .orderBy('external_id', 'asc')
        .limit(limit)
        .offset(offset)
        .execute(),
      applyFilters(db.selectFrom('users'))
        .select(({ fn }) => fn.countAll<string>().as('count'))
        .executeTakeFirstOrThrow(),
      sql<{
        total_users: string
        active_users: string
        treatment_users: string
        control_users: string
        outside_users: string
      }>`
        SELECT
          count(*)::bigint AS total_users,
          count(*) FILTER (WHERE is_active)::bigint AS active_users,
          count(*) FILTER (WHERE segment = 'treatment')::bigint AS treatment_users,
          count(*) FILTER (WHERE segment = 'control')::bigint AS control_users,
          count(*) FILTER (WHERE segment = 'outside')::bigint AS outside_users
        FROM users
      `.execute(db),
    ])

    const userIds = users.map((user) => user.id)
    const [sessionRows, eventRows] = userIds.length
      ? await Promise.all([
          db.selectFrom('sessions')
            .select(({ fn }) => [
              'user_id',
              fn.countAll<string>().as('session_count'),
              fn.sum<string>('active_seconds').as('total_active_seconds'),
            ])
            .where('user_id', 'in', userIds)
            .groupBy('user_id')
            .execute(),
          db.selectFrom('events')
            .select(({ fn }) => [
              'user_id',
              fn.countAll<string>().as('event_count'),
              fn.max('occurred_at').as('last_event_at'),
            ])
            .where('user_id', 'in', userIds)
            .groupBy('user_id')
            .execute(),
        ])
      : [[], []]

    const sessionsByUser = new Map(sessionRows.map((row) => [row.user_id, row]))
    const eventsByUser = new Map(eventRows.map((row) => [row.user_id, row]))
    const total = Number(countRow.count)
    const summaryRow = summaryResult.rows[0]

    return {
      users: users.map((user) => {
        const sessionStats = sessionsByUser.get(user.id)
        const eventStats = eventsByUser.get(user.id)
        return {
          externalId: user.external_id,
          name: user.name,
          email: user.email,
          country: user.country,
          region: user.region,
          language: user.language,
          deviceType: user.device_type,
          segment: user.segment,
          isActive: user.is_active,
          isAdmin: user.is_admin,
          hasPassword: Boolean(user.password_hash),
          lastLoginAt: user.last_login_at,
          bucket: user.bucket,
          genrePreference: user.genre_preference,
          sessionCount: Number(sessionStats?.session_count ?? 0),
          totalActiveSeconds: Number(sessionStats?.total_active_seconds ?? 0),
          eventCount: Number(eventStats?.event_count ?? 0),
          lastEventAt: eventStats?.last_event_at ?? null,
        }
      }),
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
      summary: {
        totalUsers: Number(summaryRow?.total_users ?? 0),
        activeUsers: Number(summaryRow?.active_users ?? 0),
        treatmentUsers: Number(summaryRow?.treatment_users ?? 0),
        controlUsers: Number(summaryRow?.control_users ?? 0),
        outsideUsers: Number(summaryRow?.outside_users ?? 0),
      },
    }
  })

  app.get<{ Params: { userId: string } }>('/svc/v1/admin/users/:userId/activity', { preHandler: [requireAdmin] }, async (request, reply) => {
    const parsed = z.object({
      limit: z.coerce.number().int().min(1).max(200).default(50),
    }).safeParse(request.query)
    if (!parsed.success) return reply.code(400).send({ error: parsed.error.flatten() })

    const user = await db.selectFrom('users').selectAll().where('external_id', '=', request.params.userId).executeTakeFirst()
    if (!user) return reply.code(404).send({ error: 'User not found' })

    const [sessions, events, eventStatsResult, sessionStatsResult] = await Promise.all([
      db.selectFrom('sessions')
        .select(['session_id', 'segment', 'started_at', 'ended_at', 'active_seconds', 'device_type'])
        .where('user_id', '=', user.id)
        .orderBy('started_at', 'desc')
        .limit(20)
        .execute(),
      db.selectFrom('events')
        .select(['event_id', 'session_id', 'event_type', 'rail_id', 'item_key', 'media_type', 'occurred_at', 'metadata'])
        .where('user_id', '=', user.id)
        .orderBy('occurred_at', 'desc')
        .limit(parsed.data.limit)
        .execute(),
      sql<{
        event_count: string
        impression_count: string
        click_count: string
        detail_open_count: string
      }>`
        SELECT
          count(*)::bigint AS event_count,
          count(*) FILTER (WHERE event_type = 'tile_impression')::bigint AS impression_count,
          count(*) FILTER (WHERE event_type = 'tile_click')::bigint AS click_count,
          count(*) FILTER (WHERE event_type = 'detail_open')::bigint AS detail_open_count
        FROM events
        WHERE user_id = ${user.id}
      `.execute(db),
      sql<{
        session_count: string
        total_active_seconds: string
      }>`
        SELECT
          count(*)::bigint AS session_count,
          coalesce(sum(active_seconds), 0)::bigint AS total_active_seconds
        FROM sessions
        WHERE user_id = ${user.id}
      `.execute(db),
    ])

    const eventStats = eventStatsResult.rows[0]
    const sessionStats = sessionStatsResult.rows[0]

    return {
      user: {
        externalId: user.external_id,
        name: user.name,
        country: user.country,
        region: user.region,
        language: user.language,
        deviceType: user.device_type,
        segment: user.segment,
        isActive: user.is_active,
        isAdmin: user.is_admin,
        lastLoginAt: user.last_login_at,
        bucket: user.bucket,
        genrePreference: user.genre_preference,
      },
      stats: {
        sessionCount: Number(sessionStats?.session_count ?? 0),
        totalActiveSeconds: Number(sessionStats?.total_active_seconds ?? 0),
        eventCount: Number(eventStats?.event_count ?? 0),
        impressionCount: Number(eventStats?.impression_count ?? 0),
        clickCount: Number(eventStats?.click_count ?? 0),
        detailOpenCount: Number(eventStats?.detail_open_count ?? 0),
      },
      sessions: sessions.map((session) => ({
        sessionId: session.session_id,
        segment: session.segment,
        startedAt: session.started_at,
        endedAt: session.ended_at,
        activeSeconds: session.active_seconds,
        deviceType: session.device_type,
      })),
      events: events.map((event) => ({
        eventId: event.event_id,
        sessionId: event.session_id,
        eventType: event.event_type,
        railId: event.rail_id,
        itemKey: event.item_key,
        mediaType: event.media_type,
        occurredAt: event.occurred_at,
        metadata: event.metadata,
      })),
    }
  })

  app.setErrorHandler((error, request, reply) => {
    request.log.error({ err: error, requestId: request.id }, 'Request failed')
    return reply.code(500).send({ error: 'Internal server error', requestId: request.id })
  })
  return app
}

async function previewRollout(input: z.infer<typeof rolloutSchema>) {
  const users = await db.selectFrom('users').select(['id', 'segment', 'bucket']).where('is_active', '=', true)
    .orderBy('bucket').orderBy('id').execute()
  const total = await db.selectFrom('users').select(({ fn }) => fn.countAll<number>().as('count')).executeTakeFirstOrThrow()
  const basis = input.base === 'total' ? Number(total.count) : users.length
  const treatmentCount = Math.floor(basis * input.treatmentPct / 100)
  const controlCount = Math.floor(basis * input.controlPct / 100)
  return {
    treatment: Math.min(treatmentCount, users.length),
    control: Math.min(controlCount, Math.max(0, users.length - treatmentCount)),
    outside: Math.max(0, Number(total.count) - Math.min(users.length, treatmentCount + controlCount)),
  }
}

type OpsTask = 'seed_catalogue' | 'onboard_users' | 'rollout' | 'flagsmith_sync' | 'recompute_scores' | 'refresh_active' | 'refresh_analytics'

async function enqueueOpsJob(task: OpsTask, payload: Record<string, unknown>, request: FastifyRequest): Promise<string> {
  const job = await db.insertInto('jobs').values({
    id: randomUUID(), task, status: 'queued', result: payload, error: null,
  }).returning('id').executeTakeFirstOrThrow()
  if (config.LAMBDA_OPS_FUNCTION) {
    const { LambdaClient, InvokeCommand } = await import('@aws-sdk/client-lambda')
    try {
      await new LambdaClient({}).send(new InvokeCommand({
        FunctionName: config.LAMBDA_OPS_FUNCTION,
        InvocationType: 'Event',
        Payload: Buffer.from(JSON.stringify({ jobId: job.id, task, payload })),
      }))
    } catch (error) {
      await db.updateTable('jobs').set({
        status: 'failed',
        error: error instanceof Error ? error.message : 'Failed to invoke ops Lambda',
        updated_at: new Date(),
      }).where('id', '=', job.id).execute()
      throw error
    }
  } else {
    void runOpsJob({ jobId: job.id, task, payload }).catch((error: unknown) => {
      request.log.error({ err: error, jobId: job.id, task }, 'Local operations job failed')
    })
  }
  return job.id
}
