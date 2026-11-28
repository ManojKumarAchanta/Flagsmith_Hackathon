import { createAction } from '@reduxjs/toolkit'
import type { MetricEventType } from '@/types/metrics'
import type { ExperimentConfig, Segment } from '@/types/experiment'

export interface TrackEventPayload {
  eventType: MetricEventType
  railId?: string
  railTitle?: string
  railPosition?: number
  tilePosition?: number
  itemKey?: string
  mediaType?: string
  genreIds?: number[]
  metadata?: Record<string, string | number | boolean>
}

export const trackEvent = createAction<TrackEventPayload>('metrics/trackEvent')

export const shouldRecordMetric = (segment: Segment, config: ExperimentConfig): boolean =>
  segment !== 'outside' && config.metricsEnabledSegments.includes(segment)
