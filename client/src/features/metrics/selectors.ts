import { createSelector } from '@reduxjs/toolkit'
import type { RootState } from '@/app/store'

const selectEvents = (state: RootState) => state.metrics.events
const selectActiveMilliseconds = (state: RootState) => state.metrics.activeMilliseconds

export const selectTotalEventsBySegment = createSelector([selectEvents], (events) => ({
  treatment: events.filter((event) => event.segment === 'treatment').length,
  control: events.filter((event) => event.segment === 'control').length,
}))

export const selectCtrByRailAndSegment = createSelector([selectEvents], (events) => {
  const result: Record<string, Record<'treatment' | 'control', number>> = {}
  for (const event of events) {
    if (!event.railId || (event.eventType !== 'tile_click' && event.eventType !== 'tile_impression')) continue
    result[event.railId] ??= { treatment: 0, control: 0 }
  }
  for (const railId of Object.keys(result)) {
    for (const segment of ['treatment', 'control'] as const) {
      const railEvents = events.filter((event) => event.railId === railId && event.segment === segment)
      const impressions = railEvents.filter((event) => event.eventType === 'tile_impression').length
      const clicks = railEvents.filter((event) => event.eventType === 'tile_click').length
      result[railId][segment] = impressions ? clicks / impressions : 0
    }
  }
  return result
})

export const selectAvgEngagementTimeBySegment = createSelector(
  [selectEvents, selectActiveMilliseconds],
  (events, activeMs) => {
    const treatmentSessions = new Set(events.filter((event) => event.segment === 'treatment').map((event) => event.sessionId)).size
    const controlSessions = new Set(events.filter((event) => event.segment === 'control').map((event) => event.sessionId)).size
    return {
      treatment: treatmentSessions ? activeMs / treatmentSessions / 60000 : 0,
      control: controlSessions ? activeMs / controlSessions / 60000 : 0,
    }
  },
)

export const selectEventsByCountry = createSelector([selectEvents], (events) =>
  events.reduce<Record<string, number>>((totals, event) => {
    totals[event.country] = (totals[event.country] ?? 0) + 1
    return totals
  }, {}),
)

export const selectUplift = createSelector(
  [selectAvgEngagementTimeBySegment],
  (engagement) => engagement.control > 0 ? engagement.treatment / engagement.control : 0,
)
