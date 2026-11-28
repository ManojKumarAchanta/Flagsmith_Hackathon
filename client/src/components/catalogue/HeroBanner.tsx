import type { CatalogueItem } from '@/types/catalogue'

export function HeroBanner({ item, onOpen }: { item: CatalogueItem; onOpen: () => void }) {
  return (
    <section className="relative min-h-[390px] overflow-hidden rounded-b-lg md:min-h-[520px]" aria-label="Featured title">
      {item.backdropUrl && <img src={item.backdropUrl} alt="" className="absolute inset-0 h-full w-full object-cover" />}
      <div className="absolute inset-0 bg-gradient-to-r from-background via-background/50 to-transparent" />
      <div className="absolute bottom-10 left-4 max-w-xl md:left-8 md:bottom-16">
        <h1 className="text-3xl font-black md:text-6xl">{item.title}</h1>
        <p className="mt-3 line-clamp-3 max-w-lg text-sm text-text/90 md:text-base">{item.overview || 'No description is available for this title.'}</p>
        <button onClick={onOpen} className="mt-5 rounded bg-primary px-5 py-2.5 font-bold text-white focus:outline-none focus:ring-2 focus:ring-white">View details</button>
      </div>
    </section>
  )
}
