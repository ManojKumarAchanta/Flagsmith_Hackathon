import type { Segment } from './schema.js'

export interface RolloutCandidate {
  id: string
  bucket: number
}

export function assignSegments(
  candidates: RolloutCandidate[],
  treatmentCount: number,
  controlCount: number,
): Map<string, Segment> {
  const ordered = [...candidates].sort((a, b) => a.bucket - b.bucket || a.id.localeCompare(b.id))
  const assignments = new Map<string, Segment>()
  ordered.forEach((candidate, index) => {
    assignments.set(
      candidate.id,
      index < treatmentCount ? 'treatment' : index < treatmentCount + controlCount ? 'control' : 'outside',
    )
  })
  return assignments
}
