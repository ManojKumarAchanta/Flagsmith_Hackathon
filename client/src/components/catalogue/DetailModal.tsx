import { Modal } from '@/components/common/Modal'
import type { CatalogueItem } from '@/types/catalogue'
import { genres } from '@/config/genres.config'

export function DetailModal({ item, onClose }: { item: CatalogueItem; onClose: () => void }) {
  return (
    <Modal title={item.title} onClose={onClose}>
      {item.backdropUrl
        ? <img src={item.backdropUrl} alt={`${item.title} backdrop`} className="h-64 w-full object-cover" />
        : <div className="flex h-64 items-end bg-surface p-6"><h2 className="text-3xl font-bold">{item.title}</h2></div>}
      <div className="p-6">
        <h2 className="text-2xl font-bold">{item.title}</h2>
        <p className="mt-2 text-sm text-muted">{item.releaseDate?.slice(0, 4)} · ★ {item.voteAverage.toFixed(1)} · {item.originalLanguage} · {item.country}</p>
        <p className="mt-4 text-text/90">{item.overview || 'No description is available for this title.'}</p>
        <p className="mt-3 text-sm text-muted">{item.genreIds.map((id) => genres[id]).filter(Boolean).join(' · ')}</p>
        <button onClick={onClose} className="mt-6 rounded bg-primary px-4 py-2 font-bold">Close</button>
      </div>
    </Modal>
  )
}
