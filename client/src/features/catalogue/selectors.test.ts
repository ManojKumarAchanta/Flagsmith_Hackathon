import { describe, expect, it } from 'vitest'
import { railsConfig } from '@/config/rails.config'

describe('rail segment filtering', () => {
  it('hides dynamic rails for control and includes baseline rails', () => {
    const controlRails = railsConfig.filter((rail) => rail.visibleForSegments.includes('control'))
    expect(controlRails.some((rail) => rail.dynamic)).toBe(false)
    expect(controlRails.some((rail) => rail.id === 'trending')).toBe(true)
  })
})
