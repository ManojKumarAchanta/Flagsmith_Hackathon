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

export function Home() {
  const dispatch = useAppDispatch()
  const items = useAppSelector((state) => state.catalogue.items)
  const detail = useAppSelector((state) => state.catalogue.detailItem)
  const popupShown = useAppSelector((state) => state.preferences.popupShown)
  const popupEnabled = useAppSelector((state) => state.experiment.config.genrePopup.enabled)
  const rails = useRails()
  const [popupOpen, setPopupOpen] = useState(!popupShown && popupEnabled)
  useEngagementTimer()

  useEffect(() => { dispatch(fetchCatalogue()) }, [dispatch])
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

  return (
    <div className="min-h-screen bg-background text-text">
      <Navbar />
      {items[0] && <HeroBanner item={items[0]} onOpen={() => dispatch(openDetail(items[0]))} />}
      <main className="relative z-10 -mt-4 space-y-8 px-4 pb-12 md:px-8">
        {rails.map((rail, index) => <Rail key={rail.id} rail={rail} position={index} />)}
      </main>
      {detail && <DetailModal item={detail} onClose={() => closeDetail()} />}
      {popupOpen && <GenrePopup onClose={() => setPopupOpen(false)} />}
    </div>
  )
}
