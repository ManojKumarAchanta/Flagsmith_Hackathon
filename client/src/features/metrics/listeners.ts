import { createListenerMiddleware } from '@reduxjs/toolkit'
import type { RootState } from '@/app/store'
import { trackEvent } from '@/services/metricsService'
import { recordEvent } from './slice'
import type { MetricEvent } from '@/types/metrics'
import { appConfig } from '@/config/app.config'

export const metricsListener = createListenerMiddleware()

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
    if (state.metrics.events.length % appConfig.metricsBatchSize !== 0) return
    const batch = state.metrics.events.slice(-appConfig.metricsBatchSize)
    if (appConfig.endpoints.metrics) {
      await fetch(appConfig.endpoints.metrics, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(batch),
      })
    } else {
      console.info('[Stage metrics batch]', batch)
    }
  },
})
