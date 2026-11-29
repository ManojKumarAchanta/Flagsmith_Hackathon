import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { BrandLogo } from '@/components/common/BrandLogo'
import { authService } from '@/services/authService'
import { useAppDispatch } from '@/app/hooks'
import { login } from '@/features/auth/slice'
import { resolveExperiment, setSegment } from '@/features/experiment/slice'
import { trackEvent } from '@/services/metricsService'
import { isApiConfigured } from '@/services/apiService'
import { setSessionId } from '@/features/metrics/slice'
import {
  SUPPORTED_LOCATIONS,
  detectBrowserDevice,
  detectBrowserLocation,
} from '@/utils/browserContext'

const INPUT_CLASS =
  'w-full rounded-md border border-white/15 bg-elevated/90 px-3.5 py-3 text-sm text-white placeholder:text-muted/70 transition focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/40'

export function Login() {
  const users = authService.listUsers()
  const detectedLocation = detectBrowserLocation()
  const detectedDevice = detectBrowserDevice()

  const [mode, setMode] = useState<'signin' | 'signup'>('signin')
  const [selected, setSelected] = useState(users[0]?.id ?? '')
  const [customId, setCustomId] = useState('')
  const [loginPassword, setLoginPassword] = useState('')
  const [showLoginPassword, setShowLoginPassword] = useState(false)

  const [name, setName] = useState('')
  const [signupId, setSignupId] = useState('')
  const [email, setEmail] = useState('')
  const [signupPassword, setSignupPassword] = useState('')
  const [showSignupPassword, setShowSignupPassword] = useState(false)
  const [countryIndex, setCountryIndex] = useState(() =>
    Math.max(0, SUPPORTED_LOCATIONS.findIndex((loc) => loc.region === detectedLocation.region)),
  )

  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const dispatch = useAppDispatch()
  const navigate = useNavigate()

  const applyApiAuth = async (response: Awaited<ReturnType<typeof authService.authenticate>>) => {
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
    await dispatch(resolveExperiment({
      userId: response.user.userId,
      traits: {
        country: response.user.country,
        region: response.user.region,
        lastLogin: response.user.lastLogin,
        isActive: true,
        platform: detectedDevice,
        genrePreference: response.user.genrePreference.map(Number).filter(Number.isFinite),
      },
    })).catch(() => undefined)
    dispatch(setSegment(response.user.segment))
  }

  const submitSignIn = async () => {
    setSubmitting(true)
    setError('')
    try {
      if (isApiConfigured) {
        const response = await authService.authenticate(customId.trim() || selected, loginPassword || undefined)
        await applyApiAuth(response)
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
      const locale = SUPPORTED_LOCATIONS[countryIndex] ?? detectedLocation
      const response = await authService.signup({
        name: name.trim(),
        externalId: signupId.trim() || undefined,
        email: email.trim() || undefined,
        password: signupPassword,
        country: locale.country,
        region: locale.region,
        language: locale.language,
        deviceType: detectedDevice,
      })
      await applyApiAuth(response)
      navigate('/')
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : 'Unable to sign up.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <main className="relative flex min-h-screen items-center justify-center overflow-hidden bg-background p-4">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top,_rgb(var(--color-primary)/0.22),_transparent_55%)]" />
      <div className="animate-fade-in-up relative w-full max-w-md rounded-xl border border-white/10 bg-surface/95 p-7 shadow-2xl shadow-black/80 backdrop-blur-md">
        <div className="flex items-center justify-between">
          <BrandLogo size="lg" />
          <span className="rounded-full border border-white/10 bg-elevated/80 px-2.5 py-0.5 text-[11px] font-medium text-muted">
            Originals & Cinema
          </span>
        </div>

        <div className="mt-5 grid grid-cols-2 gap-1.5 rounded-lg bg-background/80 p-1">
          <button
            type="button"
            onClick={() => { setMode('signin'); setError('') }}
            className={`rounded-md py-2 text-sm font-semibold transition ${
              mode === 'signin' ? 'bg-primary text-white shadow' : 'text-muted hover:text-white'
            }`}
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => { setMode('signup'); setError('') }}
            className={`rounded-md py-2 text-sm font-semibold transition ${
              mode === 'signup' ? 'bg-primary text-white shadow' : 'text-muted hover:text-white'
            }`}
          >
            Sign Up
          </button>
        </div>

        {mode === 'signin' ? (
          <div className="mt-5 space-y-3.5">
            <div>
              <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-muted">
                Quick Mock Profile
              </label>
              <select
                value={selected}
                onChange={(event) => setSelected(event.target.value)}
                className={INPUT_CLASS}
              >
                {users.map((user) => (
                  <option key={user.id} value={user.id} className="bg-surface text-white">
                    {user.name} · {user.country}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-muted">
                Or Custom User ID
              </label>
              <input
                value={customId}
                onChange={(event) => setCustomId(event.target.value)}
                placeholder="e.g. mock-user-000001"
                className={INPUT_CLASS}
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-muted">
                Password <span className="font-normal normal-case text-muted/70">(if registered)</span>
              </label>
              <div className="relative">
                <input
                  type={showLoginPassword ? 'text' : 'password'}
                  value={loginPassword}
                  onChange={(event) => setLoginPassword(event.target.value)}
                  placeholder="Leave blank for mock profiles"
                  className={`${INPUT_CLASS} pr-14`}
                />
                <button
                  type="button"
                  onClick={() => setShowLoginPassword((prev) => !prev)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-muted hover:text-white"
                >
                  {showLoginPassword ? 'Hide' : 'Show'}
                </button>
              </div>
            </div>

            {error && <p role="alert" className="rounded bg-primary/15 px-3 py-2 text-sm text-primary">{error}</p>}

            <button
              type="button"
              onClick={submitSignIn}
              disabled={submitting}
              className="mt-2 w-full rounded-md bg-primary py-3 text-sm font-bold text-white shadow-lg shadow-primary/25 transition hover:bg-hover disabled:opacity-60"
            >
              {submitting ? 'Signing in…' : 'Sign In'}
            </button>
          </div>
        ) : (
          <form onSubmit={submitSignUp} className="mt-5 space-y-3.5">
            <div>
              <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-muted">Full Name</label>
              <input
                required
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder="Jane Doe"
                className={INPUT_CLASS}
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-muted">
                User ID <span className="font-normal normal-case text-muted/70">(optional)</span>
              </label>
              <input
                value={signupId}
                onChange={(event) => setSignupId(event.target.value)}
                placeholder="Auto-generated if left blank"
                className={INPUT_CLASS}
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-muted">
                Email <span className="font-normal normal-case text-muted/70">(optional)</span>
              </label>
              <input
                type="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="you@example.com"
                className={INPUT_CLASS}
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-muted">Password</label>
              <div className="relative">
                <input
                  required
                  minLength={6}
                  type={showSignupPassword ? 'text' : 'password'}
                  value={signupPassword}
                  onChange={(event) => setSignupPassword(event.target.value)}
                  placeholder="At least 6 characters"
                  className={`${INPUT_CLASS} pr-14`}
                />
                <button
                  type="button"
                  onClick={() => setShowSignupPassword((prev) => !prev)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-muted hover:text-white"
                >
                  {showSignupPassword ? 'Hide' : 'Show'}
                </button>
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-muted">
                Home Country <span className="font-normal normal-case text-muted/70">(auto-detected from browser)</span>
              </label>
              <select
                value={countryIndex}
                onChange={(event) => setCountryIndex(Number(event.target.value))}
                className={INPUT_CLASS}
              >
                {SUPPORTED_LOCATIONS.map((item, idx) => (
                  <option key={item.region} value={idx} className="bg-surface text-white">
                    {item.country} ({item.region})
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center justify-between rounded-md border border-white/10 bg-background/60 px-3 py-2 text-xs text-muted">
              <span>Browser Device: <strong className="capitalize text-white">{detectedDevice}</strong></span>
              <span>Locale: <strong className="text-white">{detectedLocation.region}</strong></span>
            </div>

            {error && <p role="alert" className="rounded bg-primary/15 px-3 py-2 text-sm text-primary">{error}</p>}

            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-md bg-primary py-3 text-sm font-bold text-white shadow-lg shadow-primary/25 transition hover:bg-hover disabled:opacity-60"
            >
              {submitting ? 'Creating account…' : 'Create Account'}
            </button>
          </form>
        )}
      </div>
    </main>
  )
}
