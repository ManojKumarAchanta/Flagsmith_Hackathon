import { describe, expect, it } from 'vitest'
import { assignSegments } from '../src/rollout.js'

describe('deterministic rollout assignment', () => {
  const users = Array.from({ length: 6000 }, (_, index) => ({
    id: `user-${String(index).padStart(5, '0')}`,
    bucket: index / 60,
  }))

  it('creates exactly 600 treatment, 600 control, and 4800 outside assignments', () => {
    const assigned = assignSegments(users, 600, 600)
    expect([...assigned.values()].filter((segment) => segment === 'treatment')).toHaveLength(600)
    expect([...assigned.values()].filter((segment) => segment === 'control')).toHaveLength(600)
    expect([...assigned.values()].filter((segment) => segment === 'outside')).toHaveLength(4800)
  })

  it('keeps the treatment cohort nested when rollout increases', () => {
    const original = assignSegments(users, 600, 600)
    const expanded = assignSegments(users, 900, 600)
    const originalTreatment = new Set([...original].filter(([, segment]) => segment === 'treatment').map(([id]) => id))
    const expandedTreatment = new Set([...expanded].filter(([, segment]) => segment === 'treatment').map(([id]) => id))
    expect([...originalTreatment].every((id) => expandedTreatment.has(id))).toBe(true)
  })
})
