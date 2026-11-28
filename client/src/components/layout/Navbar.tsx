import { useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { genres } from '@/config/genres.config'
import { useAppDispatch, useAppSelector } from '@/app/hooks'
import { logout, updateUserLocation } from '@/features/auth/slice'
import { Modal } from '@/components/common/Modal'
import { BrandLogo } from '@/components/common/BrandLogo'
import { authService } from '@/services/authService'
import { isApiConfigured } from '@/services/apiService'
import { SUPPORTED_LOCATIONS, detectBrowserLocation } from '@/utils/browserContext'
import {
  CUSTOM_THEME_STORAGE_KEY,
  DEFAULT_THEME_ID,
  THEMES,
  THEME_STORAGE_KEY,
  applyCustomColors,
  applyTheme,
  type ThemeId,
} from '@/config/theme.config'

export function Navbar() {
  const dispatch = useAppDispatch()
  const navigate = useNavigate()
  const location = useLocation()
  const user = useAppSelector((state) => state.auth.user)
  const segment = useAppSelector((state) => state.experiment.segment)
  const genreIds = useAppSelector((state) => state.preferences.genreIds)

  const [scrolled, setScrolled] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  const [profileOpen, setProfileOpen] = useState(false)
  const [locationRegion, setLocationRegion] = useState(user?.region ?? 'IN')
  const [savingLocation, setSavingLocation] = useState(false)
  const [locationNotice, setLocationNotice] = useState('')
  const [activeTheme, setActiveTheme] = useState<ThemeId>(() => (localStorage.getItem(THEME_STORAGE_KEY) as ThemeId) || DEFAULT_THEME_ID)
  const [customPrimary, setCustomPrimary] = useState('#FF6B35')
  const [customAccent, setCustomAccent] = useState('#2EC4B6')
  const menuRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24)
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  useEffect(() => {
    const onClickOutside = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setMenuOpen(false)
      }
    }
    document.addEventListener('mousedown', onClickOutside)
    return () => document.removeEventListener('mousedown', onClickOutside)
  }, [])

  const initials = user?.name
    ? user.name.split(' ').map((part) => part[0]).join('').slice(0, 2).toUpperCase()
    : 'ST'

  const handleLogout = () => {
    setMenuOpen(false)
    dispatch(logout())
    navigate('/login')
  }

  const handleSaveLocation = async (nextRegion: string) => {
    const loc = SUPPORTED_LOCATIONS.find((item) => item.region === nextRegion)
    if (!loc) return
    setSavingLocation(true)
    setLocationNotice('')
    try {
      if (isApiConfigured) {
        await authService.updateLocation({ country: loc.country, region: loc.region, language: loc.language })
      }
      dispatch(updateUserLocation({ country: loc.country, region: loc.region }))
      setLocationRegion(loc.region)
      setLocationNotice(`Home location updated to ${loc.country} (${loc.region}).`)
    } catch (err) {
      setLocationNotice(err instanceof Error ? err.message : 'Failed to update location.')
    } finally {
      setSavingLocation(false)
    }
  }

  const navLinkClass = (path: string) =>
    `text-sm font-medium transition-colors ${location.pathname === path ? 'text-white' : 'text-muted hover:text-white'}`

  return (
    <>
      <nav
        className={`fixed inset-x-0 top-0 z-40 flex h-16 items-center justify-between px-4 transition-colors duration-300 md:px-8 ${
          scrolled
            ? 'bg-background/95 shadow-lg shadow-black/50 backdrop-blur-md border-b border-white/5'
            : 'bg-gradient-to-b from-black/90 via-black/50 to-transparent'
        }`}
      >
        <div className="flex items-center gap-6">
          <Link to="/" aria-label="ZUVIRA Home">
            <BrandLogo size="md" />
          </Link>
          <div className="hidden items-center gap-5 sm:flex">
            {user && <Link to="/" className={navLinkClass('/')}>Browse</Link>}
            {user && <Link to="/search" className={navLinkClass('/search')}>Search</Link>}
          </div>
        </div>

        <div className="flex items-center gap-3">
          {user ? (
            <div ref={menuRef} className="relative">
              <button
                type="button"
                onClick={() => setMenuOpen((prev) => !prev)}
                className="flex items-center gap-2.5 rounded-full border border-white/10 bg-surface/80 py-1 pl-1.5 pr-3 text-sm transition hover:border-white/25 hover:bg-elevated"
                aria-expanded={menuOpen}
                aria-haspopup="menu"
              >
                <span className="flex h-7 w-7 items-center justify-center rounded-full bg-primary text-xs font-bold text-white">
                  {initials}
                </span>
                <span className="hidden max-w-28 truncate font-medium text-white sm:inline">{user.name}</span>
                <span className="text-xs text-muted">▾</span>
              </button>

              {menuOpen && (
                <div
                  role="menu"
                  className="animate-fade-in-up absolute right-0 mt-2 w-60 overflow-hidden rounded-lg border border-white/10 bg-surface/95 shadow-2xl shadow-black/80 backdrop-blur-md"
                >
                  <div className="border-b border-white/10 px-4 py-3">
                    <p className="truncate font-semibold text-white">{user.name}</p>
                    <p className="truncate font-mono text-xs text-muted">{user.id}</p>
                    <div className="mt-1.5 flex items-center gap-2 text-xs">
                      <span className="rounded bg-elevated px-2 py-0.5 text-muted">{user.country}</span>
                      <span className="rounded bg-primary/20 px-2 py-0.5 font-medium capitalize text-primary">
                        {user.segment ?? segment}
                      </span>
                    </div>
                  </div>
                  <div className="py-1">
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setMenuOpen(false)
                        setLocationRegion(user.region)
                        setLocationNotice('')
                        setProfileOpen(true)
                      }}
                      className="flex w-full items-center justify-between px-4 py-2.5 text-left text-sm text-white hover:bg-elevated"
                    >
                      <span>Profile & Location</span>
                      <span className="text-xs text-muted">Edit</span>
                    </button>
                  </div>
                  <div className="border-t border-white/10 py-1">
                    <button
                      type="button"
                      role="menuitem"
                      onClick={handleLogout}
                      className="w-full px-4 py-2.5 text-left text-sm font-semibold text-primary hover:bg-primary/15"
                    >
                      Sign Out
                    </button>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <Link to="/login" className="rounded bg-primary px-4 py-1.5 text-sm font-semibold text-white hover:bg-hover">
              Sign In
            </Link>
          )}
        </div>
      </nav>

      {profileOpen && user && (
        <Modal title="Profile Details" onClose={() => setProfileOpen(false)}>
          <div className="p-6">
            <div className="flex items-center gap-4">
              <div className="flex h-14 w-14 items-center justify-center rounded-full bg-primary text-xl font-black text-white">
                {initials}
              </div>
              <div>
                <h2 className="text-2xl font-bold text-white">{user.name}</h2>
                <p className="font-mono text-xs text-muted">{user.id}</p>
              </div>
            </div>

            <div className="mt-6 grid grid-cols-2 gap-3 text-sm">
              <div className="rounded-lg border border-white/10 bg-elevated/60 p-3">
                <p className="text-xs uppercase text-muted">Current Country</p>
                <p className="mt-1 font-semibold text-white">{user.country} ({user.region})</p>
              </div>
              <div className="rounded-lg border border-white/10 bg-elevated/60 p-3">
                <p className="text-xs uppercase text-muted">Experiment Cohort</p>
                <p className="mt-1 font-semibold capitalize text-primary">{user.segment ?? segment}</p>
              </div>
              <div className="col-span-2 rounded-lg border border-white/10 bg-elevated/60 p-3">
                <div className="flex items-center justify-between">
                  <p className="text-xs uppercase text-muted">Change Home Country & Location</p>
                  <button
                    type="button"
                    onClick={() => {
                      const detected = detectBrowserLocation()
                      void handleSaveLocation(detected.region)
                    }}
                    disabled={savingLocation}
                    className="text-xs font-semibold text-primary hover:underline disabled:opacity-50"
                  >
                    Detect from Browser
                  </button>
                </div>
                <div className="mt-2 flex gap-2">
                  <select
                    value={locationRegion}
                    onChange={(event) => setLocationRegion(event.target.value)}
                    className="flex-1 rounded border border-white/15 bg-surface px-3 py-2 text-sm text-white focus:border-primary focus:outline-none"
                  >
                    {SUPPORTED_LOCATIONS.map((loc) => (
                      <option key={loc.region} value={loc.region} className="bg-surface text-white">
                        {loc.country} ({loc.region})
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    disabled={savingLocation}
                    onClick={() => void handleSaveLocation(locationRegion)}
                    className="rounded bg-primary px-4 py-2 text-xs font-bold text-white hover:bg-hover disabled:opacity-50"
                  >
                    {savingLocation ? 'Saving…' : 'Update'}
                  </button>
                </div>
                {locationNotice && <p className="mt-2 text-xs text-green-400">{locationNotice}</p>}
              </div>
              <div className="col-span-2 rounded-lg border border-white/10 bg-elevated/60 p-3">
                <div className="flex items-center justify-between">
                  <p className="text-xs uppercase text-muted">Theme Palette</p>
                  <button
                    type="button"
                    onClick={() => {
                      localStorage.removeItem(THEME_STORAGE_KEY)
                      localStorage.removeItem(CUSTOM_THEME_STORAGE_KEY)
                      applyTheme(DEFAULT_THEME_ID)
                      setActiveTheme(DEFAULT_THEME_ID)
                    }}
                    className="text-xs font-semibold text-primary hover:underline"
                  >
                    Reset Default
                  </button>
                </div>
                <div className="mt-2 grid grid-cols-2 gap-2">
                  {(Object.values(THEMES)).map((theme) => (
                    <button
                      key={theme.id}
                      type="button"
                      onClick={() => {
                        localStorage.setItem(THEME_STORAGE_KEY, theme.id)
                        localStorage.removeItem(CUSTOM_THEME_STORAGE_KEY)
                        applyTheme(theme.id)
                        setActiveTheme(theme.id)
                      }}
                      className={`flex items-center justify-between rounded border px-2.5 py-2 text-left text-xs transition ${
                        activeTheme === theme.id
                          ? 'border-primary bg-primary/15 font-semibold text-white'
                          : 'border-white/10 bg-surface text-muted hover:text-white'
                      }`}
                    >
                      <span>{theme.label}</span>
                      <span
                        className="h-3 w-3 rounded-full"
                        style={{ backgroundColor: `rgb(${theme.colors.primary})` }}
                      />
                    </button>
                  ))}
                </div>
                <div className="mt-3 flex flex-wrap items-center gap-3 border-t border-white/10 pt-3 text-xs">
                  <label className="flex items-center gap-1.5 text-muted">
                    <span>Primary</span>
                    <input
                      type="color"
                      value={customPrimary}
                      onChange={(event) => {
                        const value = event.target.value
                        setCustomPrimary(value)
                        const next = { primary: value, accent: customAccent }
                        localStorage.setItem(CUSTOM_THEME_STORAGE_KEY, JSON.stringify(next))
                        applyCustomColors(next)
                      }}
                      className="h-6 w-8 cursor-pointer rounded border border-white/15 bg-transparent"
                    />
                  </label>
                  <label className="flex items-center gap-1.5 text-muted">
                    <span>Accent</span>
                    <input
                      type="color"
                      value={customAccent}
                      onChange={(event) => {
                        const value = event.target.value
                        setCustomAccent(value)
                        const next = { primary: customPrimary, accent: value }
                        localStorage.setItem(CUSTOM_THEME_STORAGE_KEY, JSON.stringify(next))
                        applyCustomColors(next)
                      }}
                      className="h-6 w-8 cursor-pointer rounded border border-white/15 bg-transparent"
                    />
                  </label>
                </div>
              </div>
              <div className="col-span-2 rounded-lg border border-white/10 bg-elevated/60 p-3">
                <p className="text-xs uppercase text-muted">Last Sign In</p>
                <p className="mt-1 font-semibold text-white">
                  {user.lastLogin ? new Date(user.lastLogin).toLocaleString() : 'Active session'}
                </p>
              </div>
              <div className="col-span-2 rounded-lg border border-white/10 bg-elevated/60 p-3">
                <p className="text-xs uppercase text-muted">Preferred Genres</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {(user.genrePreference?.length ? user.genrePreference : genreIds.map(String)).length ? (
                    (user.genrePreference?.length ? user.genrePreference : genreIds.map(String)).map((id) => (
                      <span key={id} className="rounded-full bg-surface px-2.5 py-1 text-xs text-white">
                        {genres[Number(id)] ?? `Genre ${id}`}
                      </span>
                    ))
                  ) : (
                    <span className="text-xs text-muted">No genre preferences selected yet.</span>
                  )}
                </div>
              </div>
            </div>

            <div className="mt-6 flex justify-between">
              <button
                type="button"
                onClick={() => { setProfileOpen(false); handleLogout() }}
                className="rounded border border-primary/40 px-4 py-2 text-sm font-semibold text-primary hover:bg-primary/15"
              >
                Sign Out
              </button>
              <button
                type="button"
                onClick={() => setProfileOpen(false)}
                className="rounded bg-primary px-5 py-2 text-sm font-bold text-white hover:bg-hover"
              >
                Done
              </button>
            </div>
          </div>
        </Modal>
      )}
    </>
  )
}
