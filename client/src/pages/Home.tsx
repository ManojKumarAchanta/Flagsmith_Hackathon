import { useEffect, useState } from 'react'
import { useAppDispatch, useAppSelector } from '@/app/hooks'
import { fetchCatalogue, openDetail, closeDetail as closeDetailAction } from '@/features/catalogue/slice'
import { useRails } from '@/hooks/useRails'
import { useEngagementTimer } from '@/hooks/useEngagementTimer'
import { Navbar } from '@/components/layout/Navbar'
import { HeroBanner } from '@/components/catalogue/HeroBanner'
import { Rail } from '@/components/catalogue/Rail'
import { DetailModal } from '@/components/catalogue/DetailModal'
import { GenrePopup } from '@/components/experiment/GenrePopup'
import { trackEvent } from '@/services/metricsService'
import { fetchHome, type HomeRail } from '@/services/homeService'
import { isApiConfigured } from '@/services/apiService'
import { setSegment } from '@/features/experiment/slice'
import { railsConfig } from '@/config/rails.config'
import type { RailDefinition } from '@/types/rails'

export function Home() {
  const dispatch = useAppDispatch()
  const items = useAppSelector((state) => state.catalogue.items)
  const userRegion = useAppSelector((state) => state.auth.user?.region)
  const detail = useAppSelector((state) => state.catalogue.detailItem)
  const popupShown = useAppSelector((state) => state.preferences.popupShown)
  const popupEnabled = useAppSelector((state) => state.experiment.config.genrePopup.enabled)
  const rails = useRails()
  const [serverRails, setServerRails] = useState<HomeRail[] | null>(null)
  const localFeaturedItems = items
    .filter((item) => item.region === userRegion && item.backdropUrl)
    .sort((a, b) => b.popularity - a.popularity)
    .slice(0, 5)
  const featuredItems = serverRails?.[0]?.items.filter((item) => item.backdropUrl).slice(0, 5) ?? []
  const heroSlides = featuredItems.length ? featuredItems : (localFeaturedItems.length ? localFeaturedItems : items.slice(0, 5))
  const featuredItem = heroSlides[0]
  const [popupOpen, setPopupOpen] = useState(!popupShown && popupEnabled)
  useEngagementTimer()

  useEffect(() => {
    dispatch(fetchCatalogue())
    if (!isApiConfigured) return
    fetchHome().then((home) => {
      dispatch(setSegment(home.segment))
      setServerRails(home.rails)
    }).catch((error: unknown) => {
      console.warn('Using local catalogue because the home API is unavailable.', error)
      setServerRails(null)
    })
  }, [dispatch, userRegion])
  useEffect(() => {
    dispatch(trackEvent({ eventType: 'session_start' }))
    dispatch(trackEvent({ eventType: 'page_view', metadata: { page: 'home' } }))
    const endSession = () => dispatch(trackEvent({ eventType: 'session_end' }))
    window.addEventListener('beforeunload', endSession)
    return () => window.removeEventListener('beforeunload', endSession)
  }, [dispatch])

  const closeDetail = () => {
    dispatch(trackEvent({ eventType: 'detail_close', itemKey: detail?.id }))
    dispatch(closeDetailAction())
  }
  const rawRails: Array<{ rail: RailDefinition; position: number; items?: HomeRail['items'] }> = serverRails
    ? serverRails.map((entry) => {
      const configured = railsConfig.find((rail) => rail.id === entry.railId)
      const rail: RailDefinition = configured
        ? { ...configured, title: entry.title, order: entry.position }
        : {
          id: entry.railId,
          title: entry.title,
          order: entry.position,
          source: { sortField: 'popularity', sortDirection: 'desc', limit: entry.items.length },
          visibleForSegments: ['treatment'],
          dynamic: true,
        }
      return { rail, position: entry.position, items: entry.items }
    })
    : rails.map((rail, position) => ({ rail, position }))

  const seenIds = new Set<string>()
  const seenTitles = new Set<string>()
  const uniqueRails = rawRails.filter(({ rail }) => {
    const normalizedTitle = rail.title.trim().toLowerCase()
    if (seenIds.has(rail.id) || seenTitles.has(normalizedTitle)) return false
    seenIds.add(rail.id)
    seenTitles.add(normalizedTitle)
    return true
  })

  const PROMOTED_ORDER: Record<string, number> = {
    'made-for-you': 0,
    'off-the-radar': 1,
  }
  const renderRails = [...uniqueRails]
    .sort((a, b) => {
      const aRank = PROMOTED_ORDER[a.rail.id] ?? 100
      const bRank = PROMOTED_ORDER[b.rail.id] ?? 100
      return aRank - bRank
    })
    .map((entry, index) => ({ ...entry, position: index }))

  return (
    <div className="min-h-screen bg-background text-text">
      <Navbar />
      {featuredItem && (
        <HeroBanner
          item={featuredItem}
          items={heroSlides}
          onOpen={(selected) => {
            dispatch(openDetail(selected))
            dispatch(trackEvent({ eventType: 'detail_open', itemKey: selected.id, mediaType: selected.mediaType, genreIds: selected.genreIds }))
          }}
        />
      )}
      <main className="relative z-10 -mt-8 space-y-8 px-4 pb-12 md:-mt-12 md:px-8">
        {renderRails.map(({ rail, position, items: railItems }) => (
          <Rail key={rail.id} rail={rail} position={position} items={railItems} />
        ))}
      </main>
      {detail && <DetailModal item={detail} onClose={() => closeDetail()} />}
      {popupOpen && <GenrePopup onClose={() => setPopupOpen(false)} />}
    </div>
  )
}
