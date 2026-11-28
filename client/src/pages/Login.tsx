import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { authService } from '@/services/authService'
import { useAppDispatch } from '@/app/hooks'
import { login } from '@/features/auth/slice'
import { resolveExperiment, setSegment } from '@/features/experiment/slice'
import { trackEvent } from '@/services/metricsService'
import { isApiConfigured } from '@/services/apiService'
import { setSessionId } from '@/features/metrics/slice'

const SIGNUP_COUNTRIES = [
  { country: 'India', region: 'IN', language: 'hi-IN' },
  { country: 'United States', region: 'US', language: 'en-US' },
  { country: 'South Korea', region: 'KR', language: 'ko-KR' },
  { country: 'Japan', region: 'JP', language: 'ja-JP' },
  { country: 'France', region: 'FR', language: 'fr-FR' },
  { country: 'Spain', region: 'ES', language: 'es-ES' },
  { country: 'Brazil', region: 'BR', language: 'pt-BR' },
  { country: 'Mexico', region: 'MX', language: 'es-MX' },
] as const

export function Login() {
  const users = authService.listUsers()
  const [mode, setMode] = useState<'signin' | 'signup'>('signin')
  const [selected, setSelected] = useState(users[0]?.id ?? '')
  const [customId, setCustomId] = useState('')
  const [loginPassword, setLoginPassword] = useState('')

  const [name, setName] = useState('')
  const [signupId, setSignupId] = useState('')
  const [email, setEmail] = useState('')
  const [signupPassword, setSignupPassword] = useState('')
  const [countryIndex, setCountryIndex] = useState(0)
  const [deviceType, setDeviceType] = useState<'desktop' | 'mobile' | 'tablet'>('desktop')

  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const dispatch = useAppDispatch()
  const navigate = useNavigate()

  const applyApiAuth = (response: Awaited<ReturnType<typeof authService.authenticate>>) => {
    dispatch(login({
      user: {
        id: response.user.userId,
        name: response.user.name,
        country: response.user.country,
        region: response.user.region,
        lastLogin: response.user.lastLogin,
        segment: response.user.segment,
        genrePreference: response.user.genrePreference,
      },
      token: response.token,
    }))
    dispatch(setSegment(response.user.segment))
    dispatch(setSessionId(response.sessionId))
  }

  const submitSignIn = async () => {
    setSubmitting(true)
    setError('')
    try {
      if (isApiConfigured) {
        const response = await authService.authenticate(customId.trim() || selected, loginPassword || undefined)
        applyApiAuth(response)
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

  const submitSignUp = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!isApiConfigured) {
      setError('Sign up requires the backend API (VITE_API_BASE_URL).')
      return
    }
    setSubmitting(true)
    setError('')
    try {
      const locale = SIGNUP_COUNTRIES[countryIndex] ?? SIGNUP_COUNTRIES[0]
      const response = await authService.signup({
        name: name.trim(),
        externalId: signupId.trim() || undefined,
        email: email.trim() || undefined,
        password: signupPassword,
        country: locale.country,
        region: locale.region,
        language: locale.language,
        deviceType,
      })
      applyApiAuth(response)
      navigate('/')
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : 'Unable to sign up.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-background p-4">
      <div className="w-full max-w-md rounded-lg bg-surface p-6">
        <h1 className="text-3xl font-black text-primary">STAGE</h1>

        <div className="mt-4 grid grid-cols-2 gap-2 rounded bg-elevated p-1">
          <button
            type="button"
            onClick={() => { setMode('signin'); setError('') }}
            className={`rounded py-2 text-sm font-semibold ${mode === 'signin' ? 'bg-primary text-white' : 'text-muted'}`}
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => { setMode('signup'); setError('') }}
            className={`rounded py-2 text-sm font-semibold ${mode === 'signup' ? 'bg-primary text-white' : 'text-muted'}`}
          >
            Sign Up
          </button>
        </div>

        {mode === 'signin' ? (
          <>
            <p className="mt-4 text-sm text-muted">Choose a mock profile or enter your User ID</p>
            <select value={selected} onChange={(event) => setSelected(event.target.value)} className="mt-3 w-full rounded border border-elevated bg-elevated p-3">
              {users.map((user) => <option key={user.id} value={user.id}>{user.name} · {user.country}</option>)}
            </select>
            <input value={customId} onChange={(event) => setCustomId(event.target.value)} placeholder="Or enter a user ID (e.g. mock-user-000001)" className="mt-3 w-full rounded border border-elevated bg-elevated p-3" />
            <input type="password" value={loginPassword} onChange={(event) => setLoginPassword(event.target.value)} placeholder="Password (required for signed-up accounts)" className="mt-3 w-full rounded border border-elevated bg-elevated p-3" />
            {error && <p role="alert" className="mt-3 text-sm text-primary">{error}</p>}
            <button onClick={submitSignIn} disabled={submitting} className="mt-5 w-full rounded bg-primary py-3 font-bold disabled:opacity-60">
              {submitting ? 'Signing in…' : 'Continue'}
            </button>
          </>
        ) : (
          <form onSubmit={submitSignUp} className="mt-4 space-y-3">
            <input required value={name} onChange={(event) => setName(event.target.value)} placeholder="Full name" className="w-full rounded border border-elevated bg-elevated p-3" />
            <input value={signupId} onChange={(event) => setSignupId(event.target.value)} placeholder="Custom User ID (optional, auto-generated if blank)" className="w-full rounded border border-elevated bg-elevated p-3" />
            <input type="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="Email (optional)" className="w-full rounded border border-elevated bg-elevated p-3" />
            <input required minLength={6} type="password" value={signupPassword} onChange={(event) => setSignupPassword(event.target.value)} placeholder="Password (min 6 characters)" className="w-full rounded border border-elevated bg-elevated p-3" />
            <div className="grid grid-cols-2 gap-2">
              <select value={countryIndex} onChange={(event) => setCountryIndex(Number(event.target.value))} className="rounded border border-elevated bg-elevated p-3 text-sm">
                {SIGNUP_COUNTRIES.map((item, idx) => <option key={item.region} value={idx}>{item.country}</option>)}
              </select>
              <select value={deviceType} onChange={(event) => setDeviceType(event.target.value as 'desktop' | 'mobile' | 'tablet')} className="rounded border border-elevated bg-elevated p-3 text-sm">
                <option value="desktop">Desktop</option>
                <option value="mobile">Mobile</option>
                <option value="tablet">Tablet</option>
              </select>
            </div>
            {error && <p role="alert" className="text-sm text-primary">{error}</p>}
            <button type="submit" disabled={submitting} className="w-full rounded bg-primary py-3 font-bold disabled:opacity-60">
              {submitting ? 'Creating account…' : 'Create Account'}
            </button>
          </form>
        )}

        <div className="mt-4 text-center">
          <Link to="/admin/users" className="text-xs text-muted underline hover:text-text">
            Admin: Users & Activity Dashboard →
          </Link>
        </div>
      </div>
    </main>
  )
}
