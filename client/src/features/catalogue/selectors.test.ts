import { describe, expect, it } from 'vitest'
import { railsConfig } from '@/config/rails.config'

describe('rail segment filtering', () => {
  it('hides dynamic rails for control and includes baseline rails', () => {
    const controlRails = railsConfig.filter((rail) => rail.visibleForSegments.includes('control'))
    expect(controlRails.some((rail) => rail.dynamic)).toBe(false)
    expect(controlRails.some((rail) => rail.id === 'trending')).toBe(true)
  })

  it('keeps country rails first and exposes only the configured personalized treatment rails', () => {
    const orderedRails = [...railsConfig].sort((a, b) => a.order - b.order)
    const dynamicRails = railsConfig.filter((rail) => rail.dynamic)
    expect(orderedRails.slice(0, 2).every((rail) => rail.kind === 'country')).toBe(true)
    expect(dynamicRails.map((rail) => rail.id)).toEqual(['made-for-you', 'off-the-radar'])
  })
})
