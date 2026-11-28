import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { authService } from '@/services/authService'
import { useAppDispatch } from '@/app/hooks'
import { login } from '@/features/auth/slice'
import { resolveExperiment } from '@/features/experiment/slice'
import { trackEvent } from '@/services/metricsService'
import { isApiConfigured } from '@/services/apiService'
import { setSegment } from '@/features/experiment/slice'
import { setSessionId } from '@/features/metrics/slice'

export function Login() {
  const users = authService.listUsers()
  const [selected, setSelected] = useState(users[0]?.id ?? '')
  const [customId, setCustomId] = useState('')
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const dispatch = useAppDispatch()
  const navigate = useNavigate()

  const submit = async () => {
    setSubmitting(true)
    setError('')
    try {
      if (isApiConfigured) {
        const response = await authService.authenticate(customId.trim() || selected)
        const user = {
          id: response.user.userId,
          name: response.user.name,
          country: response.user.country,
          region: response.user.region,
          lastLogin: response.user.lastLogin,
          segment: response.user.segment,
          genrePreference: response.user.genrePreference,
        }
        dispatch(login({ user, token: response.token }))
        dispatch(setSegment(response.user.segment))
        dispatch(setSessionId(response.sessionId))
      } else {
        const user = authService.findUser(selected) ?? {
          id: customId.trim() || 'guest', name: 'Guest', country: 'United States',
          region: 'US', lastLogin: new Date().toISOString(),
        }
        const activeWindowMs = 15 * 24 * 60 * 60 * 1000
        const isActive = Date.now() - new Date(user.lastLogin).getTime() <= activeWindowMs
        dispatch(login({ user }))
        await dispatch(resolveExperiment({
          userId: user.id,
          traits: {
            country: user.country, region: user.region, lastLogin: user.lastLogin,
            isActive, platform: 'web', genrePreference: [],
          },
        })).unwrap()
        dispatch(trackEvent({ eventType: 'login' }))
      }
      navigate('/')
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : 'Unable to sign in.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-background p-4">
      <div className="w-full max-w-md rounded-lg bg-surface p-6">
        <h1 className="text-3xl font-black text-primary">STAGE</h1>
        <p className="mt-2 text-muted">Choose a mock profile</p>
        <select value={selected} onChange={(event) => setSelected(event.target.value)} className="mt-6 w-full rounded border border-elevated bg-elevated p-3">
          {users.map((user) => <option key={user.id} value={user.id}>{user.name} · {user.country}</option>)}
        </select>
        <input value={customId} onChange={(event) => setCustomId(event.target.value)} placeholder="Or enter a user ID" className="mt-3 w-full rounded border border-elevated bg-elevated p-3" />
        {error && <p role="alert" className="mt-3 text-sm text-primary">{error}</p>}
        <button onClick={submit} disabled={submitting} className="mt-5 w-full rounded bg-primary py-3 font-bold disabled:opacity-60">{submitting ? 'Signing in…' : 'Continue'}</button>
      </div>
    </main>
  )
}
