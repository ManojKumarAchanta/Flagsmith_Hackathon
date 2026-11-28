import { describe, expect, it } from 'vitest'
import { metricsAreEnabledFor } from '../src/metrics-policy.js'

describe('metrics policy', () => {
  it('drops outside users regardless of the enabled-segment list', () => {
    expect(metricsAreEnabledFor('outside', ['treatment', 'control'])).toBe(false)
    expect(metricsAreEnabledFor('treatment', ['treatment', 'control'])).toBe(true)
    expect(metricsAreEnabledFor('control', ['treatment'])).toBe(false)
  })
})
