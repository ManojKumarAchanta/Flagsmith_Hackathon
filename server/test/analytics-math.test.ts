import { describe, expect, it } from 'vitest'
import { twoProportionTest, welchTest } from '../src/analytics-math.js'

describe('analytics comparison math', () => {
  it('returns CTR difference, p-value and confidence interval', () => {
    const result = twoProportionTest(20, 100, 10, 100)
    expect(result.difference).toBeCloseTo(0.1)
    expect(result.pValue).toBeGreaterThanOrEqual(0)
    expect(result.confidenceInterval?.[0]).toBeLessThan(0.1)
    expect(result.confidenceInterval?.[1]).toBeGreaterThan(0.1)
  })

  it('guards empty groups for both tests', () => {
    expect(twoProportionTest(0, 0, 1, 3).pValue).toBeNull()
    expect(welchTest(1, 0, 0, 0, 0, 2).confidenceInterval).toBeNull()
  })
})
