import { useRef } from 'react'
import type { CatalogueItem } from '@/types/catalogue'
import { Placeholder } from '@/components/common/Placeholder'
import { isComingSoon } from '@/utils/dateUtils'
import { useAppSelector } from '@/app/hooks'
import { useImpression } from '@/hooks/useImpression'
import { trackEvent } from '@/services/metricsService'
import { useAppDispatch } from '@/app/hooks'
import { openDetail } from '@/features/catalogue/slice'

interface Props {
  item: CatalogueItem
  railId: string
  railTitle: string
  railPosition: number
  tilePosition: number
}

export function Tile({ item, railId, railTitle, railPosition, tilePosition }: Props) {
  const dispatch = useAppDispatch()
  const comingSoonEnabled = useAppSelector((state) => state.experiment.config.comingSoonCheck)
  const tileRef = useRef<HTMLButtonElement>(null)
  useImpression(tileRef, () => dispatch(trackEvent({
    eventType: 'tile_impression', railId, railTitle, railPosition, tilePosition,
    itemKey: item.id, mediaType: item.mediaType, genreIds: item.genreIds,
  })))

  const open = () => {
    dispatch(trackEvent({ eventType: 'tile_click', railId, railTitle, railPosition, tilePosition, itemKey: item.id, mediaType: item.mediaType, genreIds: item.genreIds }))
    dispatch(openDetail(item))
    dispatch(trackEvent({ eventType: 'detail_open', railId, railTitle, railPosition, tilePosition, itemKey: item.id, mediaType: item.mediaType, genreIds: item.genreIds }))
  }

  return (
    <button ref={tileRef} type="button" onClick={open}
      className="group relative aspect-[2/3] w-full shrink-0 snap-start overflow-hidden rounded-md bg-surface text-left ring-1 ring-white/5 transition-shadow duration-300 hover:shadow-xl hover:shadow-black/80 hover:ring-primary/70 focus:outline-none focus:ring-2 focus:ring-primary"
      title={item.originalTitle}>
      {item.posterUrl
        ? <img src={item.posterUrl} alt={`${item.title} poster`} loading="lazy" className="h-full w-full object-cover transition-transform duration-500 ease-out will-change-transform group-hover:scale-105" />
        : <Placeholder title={item.title} />}
      {isComingSoon(item.releaseDate, comingSoonEnabled) && (
        <span className="absolute left-2 top-2 rounded bg-primary px-2 py-1 text-xs font-bold shadow">Coming soon</span>
      )}
      <span className="pointer-events-none absolute inset-x-0 bottom-0 translate-y-2 bg-gradient-to-t from-black via-black/80 to-transparent p-3 text-sm opacity-0 transition-all duration-300 group-hover:translate-y-0 group-hover:opacity-100">
        <strong className="block truncate text-white">{item.title}</strong>
        <span className="text-xs text-muted">{item.releaseDate?.slice(0, 4)} · ★ {item.voteAverage.toFixed(1)} · View</span>
      </span>
    </button>
  )
}
