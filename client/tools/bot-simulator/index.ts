import { randomUUID } from 'node:crypto'
import { botProfiles } from './botProfiles.config.ts'

interface AdminUser {
  externalId: string
  country: string
  region: string
  deviceType: 'mobile' | 'tablet' | 'desktop'
  segment: 'treatment' | 'control' | 'outside'
}

interface HomeRailItem {
  itemKey: string
  mediaType: 'movie' | 'tv'
  genre_ids?: number[]
  genreIds?: number[]
}

interface HomeRail {
  railId: string
  title: string
  position: number
  items: HomeRailItem[]
}

const args = Object.fromEntries(
  process.argv.slice(2)
    .map((value, index, all) => (value.startsWith('--') ? [value.slice(2), all[index + 1]] : []))
    .filter((entry) => entry.length === 2),
)

const apiBase = (args.api ?? process.env.API_BASE_URL ?? 'https://d3bje90pf55dbk.cloudfront.net/svc/v1').replace(/\/$/, '')
const adminKey = args['admin-key'] ?? process.env.ADMIN_KEY ?? ''
const perSegment = Number(args['per-segment'] ?? 150)
const concurrency = Math.max(1, Math.min(20, Number(args.concurrency ?? 8)))

if (!adminKey) {
  console.error('Error: ADMIN_KEY env var or --admin-key argument is required.')
  process.exit(1)
}

let seed = 0x5eed1234
const random = () => {
  seed = (seed * 1664525 + 1013904223) >>> 0
  return seed / 0x100000000
}
const range = (min: number, max: number) => min + random() * (max - min)

async function apiJson<T>(path: string, init: RequestInit = {}): Promise<T> {
  const response = await fetch(`${apiBase}${path}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(init.headers ?? {}),
    },
  })
  if (!response.ok) {
    const text = await response.text().catch(() => '')
    throw new Error(`${init.method ?? 'GET'} ${path} failed (${response.status}): ${text}`)
  }
  return response.json() as Promise<T>
}

async function fetchUsersForSegment(segment: 'treatment' | 'control', limitCount: number): Promise<AdminUser[]> {
  const collected: AdminUser[] = []
  let page = 1
  while (collected.length < limitCount) {
    const data = await apiJson<{ users: AdminUser[]; pagination: { totalPages: number } }>(
      `/admin/users?page=${page}&limit=100&segment=${segment}&isActive=true`,
      { headers: { 'X-Admin-Key': adminKey } },
    )
    if (!data.users.length) break
    collected.push(...data.users)
    if (page >= data.pagination.totalPages) break
    page += 1
  }
  return collected.slice(0, limitCount)
}

async function simulateUser(user: AdminUser): Promise<{ accepted: number; dropped: number; segment: 'treatment' | 'control' }> {
  const segment = user.segment === 'treatment' ? 'treatment' : 'control'
  const profile = botProfiles[segment]

  const auth = await apiJson<{
    token: string
    sessionId: string
    user: { userId: string; country: string; region: string; segment: string }
  }>('/auth/login', {
    method: 'POST',
    headers: { 'X-Admin-Key': adminKey },
    body: JSON.stringify({ externalId: user.externalId }),
  })

  const home = await apiJson<{ segment: string; rails: HomeRail[] }>('/home', {
    headers: { Authorization: `Bearer ${auth.token}` },
  })

  const now = Date.now()
  const activeSeconds = Math.floor(range(profile.sessionMinutes.min, profile.sessionMinutes.max) * 60)
  const makeTimestamp = (offsetMs = 0) => new Date(now + offsetMs).toISOString()

  const events: Array<Record<string, unknown>> = [
    {
      eventId: randomUUID(),
      timestamp: makeTimestamp(),
      userId: auth.user.userId,
      sessionId: auth.sessionId,
      deviceType: user.deviceType,
      eventType: 'session_start',
      genreIds: [],
    },
    {
      eventId: randomUUID(),
      timestamp: makeTimestamp(200),
      userId: auth.user.userId,
      sessionId: auth.sessionId,
      deviceType: user.deviceType,
      eventType: 'page_view',
      genreIds: [],
      metadata: { page: 'home' },
    },
  ]

  let offset = 500
  for (const rail of home.rails) {
    events.push({
      eventId: randomUUID(),
      timestamp: makeTimestamp(offset),
      userId: auth.user.userId,
      sessionId: auth.sessionId,
      deviceType: user.deviceType,
      eventType: 'rail_impression',
      railId: rail.railId,
      railTitle: rail.title,
      railPosition: rail.position,
      genreIds: [],
    })
    offset += 100

    if (random() < profile.scrollPropensity) {
      events.push({
        eventId: randomUUID(),
        timestamp: makeTimestamp(offset),
        userId: auth.user.userId,
        sessionId: auth.sessionId,
        deviceType: user.deviceType,
        eventType: 'rail_scroll',
        railId: rail.railId,
        railTitle: rail.title,
        railPosition: rail.position,
        genreIds: [],
      })
      offset += 100
    }

    const isPersonalizedRail = rail.railId === 'made-for-you' || rail.railId === 'off-the-radar'
    const clickRate = Math.min(0.65, profile.clickPropensity * (isPersonalizedRail ? profile.personalizedClickBoost : 1))
    const tileSample = rail.items.slice(0, 6)

    for (let tilePos = 0; tilePos < tileSample.length; tilePos += 1) {
      const item = tileSample[tilePos]!
      const genreIds = item.genreIds ?? item.genre_ids ?? []
      events.push({
        eventId: randomUUID(),
        timestamp: makeTimestamp(offset),
        userId: auth.user.userId,
        sessionId: auth.sessionId,
        deviceType: user.deviceType,
        eventType: 'tile_impression',
        railId: rail.railId,
        railTitle: rail.title,
        railPosition: rail.position,
        tilePosition: tilePos,
        itemKey: item.itemKey,
        mediaType: item.mediaType,
        genreIds,
      })
      offset += 50

      if (random() < profile.hoverPropensity) {
        events.push({
          eventId: randomUUID(),
          timestamp: makeTimestamp(offset),
          userId: auth.user.userId,
          sessionId: auth.sessionId,
          deviceType: user.deviceType,
          eventType: 'tile_hover',
          railId: rail.railId,
          railTitle: rail.title,
          railPosition: rail.position,
          tilePosition: tilePos,
          itemKey: item.itemKey,
          mediaType: item.mediaType,
          genreIds,
        })
        offset += 50
      }

      if (random() < clickRate) {
        events.push({
          eventId: randomUUID(),
          timestamp: makeTimestamp(offset),
          userId: auth.user.userId,
          sessionId: auth.sessionId,
          deviceType: user.deviceType,
          eventType: 'tile_click',
          railId: rail.railId,
          railTitle: rail.title,
          railPosition: rail.position,
          tilePosition: tilePos,
          itemKey: item.itemKey,
          mediaType: item.mediaType,
          genreIds,
        })
        events.push({
          eventId: randomUUID(),
          timestamp: makeTimestamp(offset + 20),
          userId: auth.user.userId,
          sessionId: auth.sessionId,
          deviceType: user.deviceType,
          eventType: 'detail_open',
          railId: rail.railId,
          railTitle: rail.title,
          railPosition: rail.position,
          tilePosition: tilePos,
          itemKey: item.itemKey,
          mediaType: item.mediaType,
          genreIds,
        })
        events.push({
          eventId: randomUUID(),
          timestamp: makeTimestamp(offset + 40),
          userId: auth.user.userId,
          sessionId: auth.sessionId,
          deviceType: user.deviceType,
          eventType: 'detail_close',
          itemKey: item.itemKey,
          mediaType: item.mediaType,
          genreIds,
        })
        offset += 100
      }
    }
  }

  events.push({
    eventId: randomUUID(),
    timestamp: makeTimestamp(offset + 500),
    userId: auth.user.userId,
    sessionId: auth.sessionId,
    deviceType: user.deviceType,
    eventType: 'session_end',
    genreIds: [],
    metadata: { activeSeconds },
  })

  const result = await apiJson<{ accepted: number; dropped: number }>('/metrics/events', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${auth.token}`,
      'X-Admin-Key': adminKey,
    },
    body: JSON.stringify({ events: events.slice(0, 500) }),
  })

  return { accepted: result.accepted, dropped: result.dropped, segment }
}

async function main() {
  console.info(`Fetching up to ${perSegment} treatment & ${perSegment} control users from ${apiBase}...`)
  const [treatmentUsers, controlUsers] = await Promise.all([
    fetchUsersForSegment('treatment', perSegment),
    fetchUsersForSegment('control', perSegment),
  ])
  const queue = [...treatmentUsers, ...controlUsers]
  console.info(`Simulating ${treatmentUsers.length} treatment + ${controlUsers.length} control users (concurrency=${concurrency})...`)

  let cursor = 0
  let acceptedTotal = 0
  let droppedTotal = 0
  let failedUsers = 0

  const workers = Array.from({ length: concurrency }, async () => {
    while (cursor < queue.length) {
      const user = queue[cursor++]
      if (!user) continue
      try {
        const res = await simulateUser(user)
        acceptedTotal += res.accepted
        droppedTotal += res.dropped
      } catch (err) {
        failedUsers += 1
        console.warn(`Failed ${user.externalId}: ${err instanceof Error ? err.message : String(err)}`)
      }
    }
  })
  await Promise.all(workers)

  console.info(`Simulation complete: accepted=${acceptedTotal}, dropped=${droppedTotal}, failedUsers=${failedUsers}`)
  console.info('Refreshing analytics materialized view...')
  await apiJson('/admin/jobs', {
    method: 'POST',
    headers: { 'X-Admin-Key': adminKey },
    body: JSON.stringify({ task: 'refresh_analytics', payload: {} }),
  })
  console.info('Triggered refresh_analytics. Check /analytics and /svc/v1/analytics/comparison!')
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
