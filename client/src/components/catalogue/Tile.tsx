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
      className="group relative aspect-[2/3] w-full shrink-0 snap-start overflow-hidden rounded-md bg-surface text-left focus:outline-none focus:ring-2 focus:ring-primary"
      title={item.originalTitle}>
      {item.posterUrl
        ? <img src={item.posterUrl} alt={`${item.title} poster`} loading="lazy" className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105" />
        : <Placeholder title={item.title} />}
      {isComingSoon(item.releaseDate, comingSoonEnabled) && (
        <span className="absolute left-2 top-2 rounded bg-primary px-2 py-1 text-xs font-bold">Coming soon</span>
      )}
      <span className="absolute inset-x-0 bottom-0 translate-y-full bg-gradient-to-t from-black p-3 text-sm opacity-0 transition group-hover:translate-y-0 group-hover:opacity-100">
        <strong className="block">{item.title}</strong>
        <span className="text-xs text-muted">{item.releaseDate?.slice(0, 4)} · ★ {item.voteAverage.toFixed(1)} · View</span>
      </span>
    </button>
  )
}
