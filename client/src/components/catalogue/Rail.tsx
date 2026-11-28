import { useEffect, useRef, useState } from 'react'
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
  const sectionRef = useRef<HTMLElement>(null)
  const [visible, setVisible] = useState(position < 2)

  useEffect(() => {
    if (visible) return
    const node = sectionRef.current
    if (!node || typeof IntersectionObserver === 'undefined') {
      setVisible(true)
      return
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setVisible(true)
          observer.disconnect()
        }
      },
      { threshold: 0.06, rootMargin: '60px 0px' },
    )
    observer.observe(node)
    return () => observer.disconnect()
  }, [visible])

  if (!items.length) return null

  const scroll = (direction: number) => {
    scroller.current?.scrollBy({ left: direction * scroller.current.clientWidth * 0.8, behavior: 'smooth' })
    dispatch(trackEvent({ eventType: 'rail_arrow_click', railId: rail.id, railTitle: rail.title, railPosition: position }))
  }

  return (
    <section
      ref={sectionRef}
      className={`group/rail relative transition-all duration-700 ease-out ${
        visible ? 'translate-y-0 opacity-100' : 'translate-y-6 opacity-0'
      }`}
      aria-label={rail.title}
    >
      <div className="mb-2.5 flex items-end justify-between">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-text md:text-2xl">{rail.title}</h2>
          {rail.description && <p className="text-sm text-muted">{rail.description}</p>}
        </div>
      </div>
      <button
        aria-label={`Previous ${rail.title}`}
        onClick={() => scroll(-1)}
        className="absolute left-0 top-1/2 z-10 hidden h-28 -translate-y-1/2 rounded-r bg-gradient-to-r from-black/90 to-black/40 px-2.5 text-2xl text-white opacity-0 transition-opacity duration-300 hover:from-black md:block md:group-hover/rail:opacity-100"
      >
        ‹
      </button>
      <div
        ref={scroller}
        onScroll={() => dispatch(trackEvent({ eventType: 'rail_scroll', railId: rail.id, railTitle: rail.title, railPosition: position }))}
        className="grid auto-cols-[32%] grid-flow-col gap-2.5 overflow-x-auto overflow-y-hidden py-1 snap-x snap-mandatory scrollbar-hide md:auto-cols-[21%] xl:auto-cols-[14.5%]"
      >
        {items.map((item, index) => <Tile key={item.id} item={item} railId={rail.id} railTitle={rail.title} railPosition={position} tilePosition={index} />)}
      </div>
      <button
        aria-label={`Next ${rail.title}`}
        onClick={() => scroll(1)}
        className="absolute right-0 top-1/2 z-10 hidden h-28 -translate-y-1/2 rounded-l bg-gradient-to-l from-black/90 to-black/40 px-2.5 text-2xl text-white opacity-0 transition-opacity duration-300 hover:from-black md:block md:group-hover/rail:opacity-100"
      >
        ›
      </button>
    </section>
  )
}
