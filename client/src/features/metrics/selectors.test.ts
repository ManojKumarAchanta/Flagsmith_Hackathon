import { describe, expect, it } from 'vitest'
import { shouldRecordMetric } from '@/services/metricsService'
import { defaultExperimentConfig } from '@/config/defaultExperimentConfig'
import { resolveVariantSegment } from '@/services/flagsmithService'

describe('experiment metrics', () => {
  it('fails safe outside and resolves known variants', () => {
    expect(shouldRecordMetric('outside', defaultExperimentConfig)).toBe(false)
    expect(shouldRecordMetric('treatment', defaultExperimentConfig)).toBe(true)
    expect(resolveVariantSegment('treatment')).toBe('treatment')
    expect(resolveVariantSegment('unknown')).toBe('outside')
  })
})
