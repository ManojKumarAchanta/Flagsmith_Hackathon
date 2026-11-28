import { createListenerMiddleware } from '@reduxjs/toolkit'
import type { RootState } from '@/app/store'
import { trackEvent } from '@/services/metricsService'
import { recordEvent } from './slice'
import type { MetricEvent } from '@/types/metrics'
import { appConfig } from '@/config/app.config'
import { apiRequest, isApiConfigured } from '@/services/apiService'

export const metricsListener = createListenerMiddleware()
let flushInProgress: Promise<void> | null = null

metricsListener.startListening({
  actionCreator: trackEvent,
  effect: (action, listenerApi) => {
    const state = listenerApi.getState() as RootState
    const segment = state.experiment.segment
    if (segment !== 'treatment' && segment !== 'control') return
    if (!state.experiment.config.metricsEnabledSegments.includes(segment)) return
    const user = state.auth.user
    if (!user) return

    const event: MetricEvent = {
      eventId: crypto.randomUUID(),
      timestamp: new Date().toISOString(),
      userId: user.id,
      sessionId: state.metrics.sessionId,
      segment,
      country: user.country,
      region: user.region,
      deviceType: window.innerWidth < 768 ? 'mobile' : window.innerWidth < 1200 ? 'tablet' : 'desktop',
      eventType: action.payload.eventType,
      railId: action.payload.railId,
      railTitle: action.payload.railTitle,
      railPosition: action.payload.railPosition,
      tilePosition: action.payload.tilePosition,
      itemKey: action.payload.itemKey,
      mediaType: action.payload.mediaType,
      genreIds: action.payload.genreIds ?? [],
      metadata: action.payload.metadata,
    }
    listenerApi.dispatch(recordEvent(event))
  },
})

metricsListener.startListening({
  actionCreator: recordEvent,
  effect: async (_action, listenerApi) => {
    const state = listenerApi.getState() as RootState
    localStorage.setItem('stage-metrics', JSON.stringify(state.metrics.events))
    const sentCount = Number(localStorage.getItem('stage-metrics-sent') ?? 0)
    const isSessionEnding = state.metrics.events.at(-1)?.eventType === 'session_end'
    if ((!isSessionEnding && state.metrics.events.length - sentCount < appConfig.metricsBatchSize) || flushInProgress) return
    flushInProgress = (async () => {
      let cursor = sentCount
      try {
        while (true) {
          const currentState = listenerApi.getState() as RootState
          const unsent = currentState.metrics.events
          const pending = unsent.length - cursor
          const closingSession = unsent.at(-1)?.eventType === 'session_end'
          if (pending < appConfig.metricsBatchSize && !(closingSession && pending > 0)) break
          const batch = unsent.slice(cursor, cursor + appConfig.metricsBatchSize)
          if (isApiConfigured) {
            await apiRequest('/metrics/events', { method: 'POST', body: JSON.stringify({ events: batch }) })
          } else if (appConfig.endpoints.metrics) {
            const response = await fetch(appConfig.endpoints.metrics, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ events: batch }),
            })
            if (!response.ok) throw new Error(`Metrics endpoint returned ${response.status}`)
          } else {
            console.info('[Stage metrics batch]', batch)
          }
          cursor += batch.length
          localStorage.setItem('stage-metrics-sent', String(cursor))
        }
      } catch (error) {
        console.error('Unable to flush metrics batch', error)
      } finally {
        flushInProgress = null
      }
    })()
    await flushInProgress
  },
})
