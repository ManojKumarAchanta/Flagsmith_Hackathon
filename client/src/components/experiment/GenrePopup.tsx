import { useState } from 'react'
import { Modal } from '@/components/common/Modal'
import { Chip } from '@/components/common/Chip'
import { genres } from '@/config/genres.config'
import { useAppDispatch, useAppSelector } from '@/app/hooks'
import { setGenrePreference, dismissGenrePopup } from '@/features/preferences/slice'
import { trackEvent } from '@/services/metricsService'
import { flagsmithService } from '@/services/flagsmithService'
import { apiRequest, isApiConfigured } from '@/services/apiService'

export function GenrePopup({ onClose }: { onClose: () => void }) {
  const dispatch = useAppDispatch()
  const max = useAppSelector((state) => state.experiment.config.genrePopup.maxSelections)
  const user = useAppSelector((state) => state.auth.user)
  const [selected, setSelected] = useState<number[]>([])
  const toggle = (id: number) => setSelected((current) => current.includes(id)
    ? current.filter((value) => value !== id)
    : current.length < max ? [...current, id] : current)

  const [error, setError] = useState('')
  const save = async () => {
    setError('')
    if (isApiConfigured) {
      try {
        await apiRequest('/users/me/preferences', {
          method: 'PATCH',
          body: JSON.stringify({ genrePreference: selected.map(String) }),
        })
      } catch (saveError) {
        setError(saveError instanceof Error ? saveError.message : 'Unable to save preferences.')
        return
      }
    }
    dispatch(setGenrePreference(selected))
    dispatch(trackEvent({ eventType: 'genre_selected', genreIds: selected }))
    if (user && !isApiConfigured) flagsmithService.setTraits({
      country: user.country, region: user.region, lastLogin: user.lastLogin,
      isActive: true, platform: 'web', genrePreference: selected,
    })
    onClose()
  }
  const dismiss = () => {
    dispatch(dismissGenrePopup())
    dispatch(trackEvent({ eventType: 'genre_popup_dismissed' }))
    onClose()
  }

  return (
    <Modal title="Pick genres you like" onClose={dismiss}>
      <div className="p-6">
        <h2 className="text-2xl font-bold">Pick genres you like</h2>
        <p className="mt-1 text-sm text-muted">Choose up to {max}.</p>
        <div className="mt-5 flex flex-wrap gap-2">
          {Object.entries(genres).map(([id, label]) => (
            <Chip key={id} label={label} selected={selected.includes(Number(id))} onClick={() => toggle(Number(id))} />
          ))}
        </div>
        <div className="mt-8 flex justify-end gap-3">
          {error && <p role="alert" className="mr-auto text-sm text-primary">{error}</p>}
          <button onClick={dismiss} className="px-4 py-2 text-muted">Not now</button>
          <button onClick={save} disabled={!selected.length} className="rounded bg-primary px-5 py-2 font-bold disabled:opacity-50">Save</button>
        </div>
      </div>
    </Modal>
  )
}
