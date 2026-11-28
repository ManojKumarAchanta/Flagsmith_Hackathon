import { useEffect, useMemo, useState } from 'react'
import { useAppDispatch, useAppSelector } from '@/app/hooks'
import { Navbar } from '@/components/layout/Navbar'
import { Tile } from '@/components/catalogue/Tile'
import { trackEvent } from '@/services/metricsService'
import { fetchCatalogue } from '@/features/catalogue/slice'

export function Search() {
  const [query, setQuery] = useState('')
  const dispatch = useAppDispatch()
  const items = useAppSelector((state) => state.catalogue.items)
  useEffect(() => { if (!items.length) dispatch(fetchCatalogue()) }, [dispatch, items.length])
  const results = useMemo(() => query.trim()
    ? items.filter((item) => `${item.title} ${item.originalTitle}`.toLowerCase().includes(query.toLowerCase())).slice(0, 40)
    : [], [items, query])
  return (
    <div className="min-h-screen bg-background pt-20 text-text">
      <Navbar />
      <main className="px-4 md:px-8">
        <input autoFocus value={query} onChange={(event) => setQuery(event.target.value)}
          onBlur={() => dispatch(trackEvent({ eventType: 'search', metadata: { query } }))}
          placeholder="Search titles" className="w-full rounded bg-elevated px-4 py-3 outline-none focus:ring-2 focus:ring-primary" />
        <div className="mt-6 grid grid-cols-3 gap-2 md:grid-cols-6 xl:grid-cols-8">
          {results.map((item, index) => <Tile key={item.id} item={item} railId="search" railTitle="Search" railPosition={0} tilePosition={index} />)}
        </div>
      </main>
    </div>
  )
}
