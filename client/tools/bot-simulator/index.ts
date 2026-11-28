import { botProfiles } from './botProfiles.config.ts'

type Segment = 'treatment' | 'control' | 'outside'
type EventType = 'session_start' | 'page_view' | 'rail_impression' | 'tile_impression' | 'tile_click' | 'rail_scroll' | 'session_end'

interface SimulatedEvent {
  eventId: string
  timestamp: string
  userId: string
  sessionId: string
  segment: 'treatment' | 'control'
  country: string
  region: string
  deviceType: 'mobile' | 'tablet' | 'desktop'
  eventType: EventType
  railId?: string
  railTitle?: string
  railPosition?: number
  tilePosition?: number
  itemKey?: string
  mediaType?: 'movie' | 'tv'
  genreIds: number[]
  metadata?: Record<string, string | number | boolean>
}

const args = Object.fromEntries(process.argv.slice(2).map((value, index, all) => value.startsWith('--') ? [value.slice(2), all[index + 1]] : []).filter((entry) => entry.length))
const totalUsers = Number(args.users ?? 6000)
const activeUsers = Number(args.active ?? 4000)
const pool = Number(args.pool ?? 1200)
const treatmentUsers = pool / 2
const controlUsers = pool / 2
const endpoint = process.env.METRICS_ENDPOINT
const countries = [
  ['India', 'IN'], ['United States', 'US'], ['South Korea', 'KR'], ['Japan', 'JP'],
  ['France', 'FR'], ['Spain', 'ES'], ['Brazil', 'BR'], ['Mexico', 'MX'],
] as const
let seed = 0x5eed1234
const random = () => {
  seed = (seed * 1664525 + 1013904223) >>> 0
  return seed / 0x100000000
}
const range = (min: number, max: number) => min + random() * (max - min)

const segmentFor = (index: number): Segment => {
  if (index < treatmentUsers) return 'treatment'
  if (index < treatmentUsers + controlUsers) return 'control'
  if (index < activeUsers) return 'outside'
  return 'outside'
}

const events: SimulatedEvent[] = []
for (let index = 0; index < totalUsers; index += 1) {
  const segment = segmentFor(index)
  if (segment === 'outside') continue
  const [country, region] = countries[index % countries.length]
  const profile = botProfiles[segment]
  const sessionId = crypto.randomUUID()
  const userId = `bot-${index}`
  const timestamp = new Date(Date.now() - Math.floor(range(0, 30)) * 86400000).toISOString()
  const base = {
    get eventId(): string { return crypto.randomUUID() },
    timestamp,
    userId,
    sessionId,
    segment,
    country,
    region,
    deviceType: 'desktop' as const,
    genreIds: [18],
  }
  events.push({ ...base, eventType: 'session_start' })
  events.push({ ...base, eventType: 'rail_impression', railId: 'trending', railTitle: 'Trending Now', railPosition: 0 })
  const scrollCount = Math.floor(range(1, 5) * profile.scrollPropensity)
  for (let scroll = 0; scroll < scrollCount; scroll += 1) {
    events.push({ ...base, eventType: 'rail_scroll', railId: 'trending', railTitle: 'Trending Now', railPosition: 0 })
  }
  const impressions = Math.floor(range(4, 10))
  for (let tile = 0; tile < impressions; tile += 1) {
    const itemKey = `bot-${index}-IN-movie-${tile}`
    events.push({ ...base, eventType: 'tile_impression', railId: 'trending', railTitle: 'Trending Now', railPosition: 0, tilePosition: tile, itemKey, mediaType: 'movie' })
    if (random() < profile.clickPropensity) {
      events.push({ ...base, eventType: 'tile_click', railId: 'trending', railTitle: 'Trending Now', railPosition: 0, tilePosition: tile, itemKey, mediaType: 'movie' })
    }
  }
  events.push({ ...base, eventType: 'session_end', metadata: { sessionMinutes: Math.floor(range(profile.sessionMinutes.min, profile.sessionMinutes.max)) } })
}

if (endpoint) {
  await fetch(endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(events) })
  console.info(`Sent ${events.length} events to ${endpoint}`)
} else {
  console.info(JSON.stringify(events.slice(0, 20), null, 2))
  console.info(`Generated ${events.length} events (set METRICS_ENDPOINT to POST the batch)`)
}
