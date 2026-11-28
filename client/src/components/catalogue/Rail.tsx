import { useRef } from 'react'
import type { RailDefinition } from '@/types/rails'
import { useAppDispatch, useAppSelector } from '@/app/hooks'
import { selectRailItems } from '@/features/catalogue/selectors'
import { Tile } from './Tile'
import { trackEvent } from '@/services/metricsService'
import type { CatalogueItem } from '@/types/catalogue'

export function Rail({ rail, position, items: serverItems }: { rail: RailDefinition; position: number; items?: CatalogueItem[] }) {
  const dispatch = useAppDispatch()
  const genreIds = useAppSelector((state) => state.preferences.genreIds)
  const localItems = useAppSelector(selectRailItems(rail, genreIds))
  const items = serverItems ?? localItems
  const scroller = useRef<HTMLDivElement>(null)
  if (!items.length) return null

  const scroll = (direction: number) => {
    scroller.current?.scrollBy({ left: direction * scroller.current.clientWidth * 0.8, behavior: 'smooth' })
    dispatch(trackEvent({ eventType: 'rail_arrow_click', railId: rail.id, railTitle: rail.title, railPosition: position }))
  }

  return (
    <section className="group/rail relative" aria-label={rail.title}>
      <div className="mb-2 flex items-end justify-between">
        <div>
          <h2 className="text-xl font-bold md:text-2xl">{rail.title}</h2>
          {rail.description && <p className="text-sm text-muted">{rail.description}</p>}
        </div>
      </div>
      <button aria-label={`Previous ${rail.title}`} onClick={() => scroll(-1)} className="absolute left-0 top-1/2 z-10 hidden h-24 -translate-y-1/2 rounded-r bg-black/70 px-2 md:group-hover/rail:block">‹</button>
      <div ref={scroller} onScroll={() => dispatch(trackEvent({ eventType: 'rail_scroll', railId: rail.id, railTitle: rail.title, railPosition: position }))} className="grid auto-cols-[32%] grid-flow-col gap-2 overflow-x-auto snap-x snap-mandatory scrollbar-hide md:auto-cols-[21%] xl:auto-cols-[14.5%]">
        {items.map((item, index) => <Tile key={item.id} item={item} railId={rail.id} railTitle={rail.title} railPosition={position} tilePosition={index} />)}
      </div>
      <button aria-label={`Next ${rail.title}`} onClick={() => scroll(1)} className="absolute right-0 top-1/2 z-10 hidden h-24 -translate-y-1/2 rounded-l bg-black/70 px-2 md:group-hover/rail:block">›</button>
    </section>
  )
}
