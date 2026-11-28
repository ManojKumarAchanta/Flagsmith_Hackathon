import type { Segment } from './schema.js'

export function metricsAreEnabledFor(
  segment: Segment,
  enabledSegments: readonly ('treatment' | 'control')[],
): boolean {
  return segment !== 'outside' && enabledSegments.includes(segment)
}
