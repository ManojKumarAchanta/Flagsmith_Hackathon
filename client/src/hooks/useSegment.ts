import { useAppSelector } from '@/app/hooks'
import type { Segment } from '@/types/experiment'

export const useSegment = (): Segment => useAppSelector((state) => state.experiment.segment)
