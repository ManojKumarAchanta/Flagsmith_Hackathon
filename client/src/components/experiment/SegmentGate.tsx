import type { PropsWithChildren } from 'react'
import { useSegment } from '@/hooks/useSegment'
import type { Segment } from '@/types/experiment'

export function SegmentGate({ allow, children }: PropsWithChildren<{ allow: Segment[] }>) {
  const segment = useSegment()
  return allow.includes(segment) ? <>{children}</> : null
}
