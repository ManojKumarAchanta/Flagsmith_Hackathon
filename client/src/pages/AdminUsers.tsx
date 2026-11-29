import { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Navbar } from '@/components/layout/Navbar'
import { useAppDispatch } from '@/app/hooks'
import { login } from '@/features/auth/slice'
import { setSegment } from '@/features/experiment/slice'
import { setSessionId } from '@/features/metrics/slice'
import { adminService, type AdminUserActivityResponse, type AdminUsersResponse } from '@/services/adminService'
import { authService } from '@/services/authService'
import type { Segment } from '@/types/experiment'

const ADMIN_KEY_STORAGE = 'stage-admin-key'
const REGIONS = ['', 'IN', 'US', 'KR', 'JP', 'FR', 'ES', 'BR', 'MX'] as const
const EXPERIMENT_FEATURES = [
  { id: 'dynamic_rails_experiment', label: 'dynamic_rails_experiment', kind: 'Multivariate (treatment / control / outside)' },
  { id: 'app_theme', label: 'app_theme', kind: 'String (aurora-emerald / velvet-saffron / royal-amethyst / crimson-noir)' },
  { id: 'experiment_config', label: 'experiment_config', kind: 'JSON (railTileLimit, genrePopup, activeWindowDays)' },
] as const

const FLAGSMITH_DASHBOARD_URL = (import.meta.env.VITE_FLAGSMITH_API_URL as string | undefined)?.replace(/\/api\/v1\/?$/, '') || ''

const SEGMENT_BADGE: Record<Segment, string> = {
  treatment: 'bg-green-700/80 text-white',
  control: 'bg-blue-700/80 text-white',
  outside: 'bg-elevated text-muted',
}

function maskUserId(value: string): string {
  if (value.length <= 4) return '••••'
  return `${value.slice(0, 2)}${'•'.repeat(Math.min(8, value.length - 4))}${value.slice(-2)}`
}

export function AdminUsers() {
  const dispatch = useAppDispatch()
  const navigate = useNavigate()

  const [adminKey, setAdminKey] = useState(() => sessionStorage.getItem(ADMIN_KEY_STORAGE) ?? '')
  const [keyInput, setKeyInput] = useState('')
  const [page, setPage] = useState(1)
  const [segment, setSegmentFilter] = useState<Segment | ''>('')
  const [isActive, setIsActiveFilter] = useState<'true' | 'false' | ''>('')
  const [region, setRegionFilter] = useState('')
  const [search, setSearch] = useState('')
  const [revealedRows, setRevealedRows] = useState<Record<string, boolean>>({})
  const [revealAll, setRevealAll] = useState(false)

  const [data, setData] = useState<AdminUsersResponse | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const [selectedUserId, setSelectedUserId] = useState<string | null>(null)
  const [activity, setActivity] = useState<AdminUserActivityResponse | null>(null)
  const [activityLoading, setActivityLoading] = useState(false)
  const [jobMessage, setJobMessage] = useState('')
  const [runningJob, setRunningJob] = useState(false)

  const [selectedFeature, setSelectedFeature] = useState<string>(EXPERIMENT_FEATURES[0].id)
  const [treatmentPct, setTreatmentPct] = useState(10)
  const [controlPct, setControlPct] = useState(10)
  const [rolloutBase, setRolloutBase] = useState<'total' | 'active'>('total')
  const [rolloutPreview, setRolloutPreview] = useState<{ treatment: number; control: number; outside: number } | null>(null)
  const [flagsmithStatus, setFlagsmithStatus] = useState<string>('checking…')
  const [lastSyncInfo, setLastSyncInfo] = useState<string>('')
  const [liveUplift, setLiveUplift] = useState<{ multiple: number | null; target: number } | null>(null)

  const loadUsers = useCallback(async (keyToUse: string) => {
    if (!keyToUse) return
    setLoading(true)
    setError('')
    try {
      const result = await adminService.listUsers(keyToUse, {
        page,
        limit: 25,
        segment,
        isActive,
        region,
        search,
      })
      setData(result)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load users')
      if (err instanceof Error && err.message.toLowerCase().includes('forbidden')) {
        sessionStorage.removeItem(ADMIN_KEY_STORAGE)
        setAdminKey('')
      }
    } finally {
      setLoading(false)
    }
  }, [page, segment, isActive, region, search])

  useEffect(() => {
    if (!adminKey) return
    let cancelled = false
    void (async () => {
      try {
        const result = await adminService.listUsers(adminKey, {
          page,
          limit: 25,
          segment,
          isActive,
          region,
          search,
        })
        if (!cancelled) {
          setData(result)
          setError('')
        }
        const [health, rolloutStatus, overview] = await Promise.all([
          adminService.getHealth().catch(() => null),
          adminService.getRolloutStatus(adminKey).catch(() => null),
          adminService.getAnalyticsOverview(adminKey).catch(() => null),
        ])
        if (!cancelled) {
          if (health) setFlagsmithStatus(health.flagsmith)
          if (rolloutStatus?.lastFlagsmithSync) {
            setLastSyncInfo(`${rolloutStatus.lastFlagsmithSync.status} (${new Date(rolloutStatus.lastFlagsmithSync.updated_at).toLocaleTimeString()})`)
          }
          if (overview) {
            setLiveUplift({ multiple: overview.upliftMultiple, target: overview.targetMultiple })
          }
        }
      } catch (err) {
        if (cancelled) return
        setError(err instanceof Error ? err.message : 'Failed to load users')
        if (err instanceof Error && err.message.toLowerCase().includes('forbidden')) {
          sessionStorage.removeItem(ADMIN_KEY_STORAGE)
          setAdminKey('')
        }
      }
    })()
    return () => {
      cancelled = true
    }
  }, [adminKey, page, segment, isActive, region, search])

  const unlockAdmin = (event: React.FormEvent) => {
    event.preventDefault()
    const trimmed = keyInput.trim()
    if (!trimmed) return
    sessionStorage.setItem(ADMIN_KEY_STORAGE, trimmed)
    setAdminKey(trimmed)
    setKeyInput('')
  }

  const lockAdmin = () => {
    sessionStorage.removeItem(ADMIN_KEY_STORAGE)
    setAdminKey('')
    setData(null)
    setSelectedUserId(null)
    setActivity(null)
  }

  const runAdminOperation = async (
    task: 'seed_catalogue' | 'onboard_users' | 'rollout' | 'flagsmith_sync' | 'recompute_scores' | 'refresh_analytics',
    payload: Record<string, unknown> = {},
  ) => {
    setRunningJob(true)
    setJobMessage(`Starting ${task}…`)
    try {
      const { jobId } = await adminService.triggerJob(adminKey, task, payload)
      setJobMessage(`Queued ${task} (job ${jobId.slice(0, 8)}…)`)
    } catch (err) {
      setJobMessage(err instanceof Error ? err.message : `Failed to start ${task}`)
    } finally {
      setRunningJob(false)
    }
  }

  const handleRollout = async (dryRun: boolean) => {
    if (treatmentPct + controlPct > 100) {
      setJobMessage('Treatment % + Control % cannot exceed 100%.')
      return
    }
    setRunningJob(true)
    setJobMessage(dryRun ? 'Calculating rollout preview…' : `Applying ${treatmentPct}% treatment / ${controlPct}% control & syncing Flagsmith…`)
    try {
      const res = await adminService.runRollout(adminKey, {
        base: rolloutBase,
        treatmentPct,
        controlPct,
        dryRun,
      })
      if (dryRun && res.treatment !== undefined && res.control !== undefined && res.outside !== undefined) {
        setRolloutPreview({ treatment: res.treatment, control: res.control, outside: res.outside })
        setJobMessage(`Preview for ${selectedFeature}: ${res.treatment} treatment, ${res.control} control, ${res.outside} outside.`)
      } else {
        setRolloutPreview(null)
        setJobMessage(`Rollout queued (job ${res.jobId?.slice(0, 8) ?? 'ok'}) — syncing cohorts to Flagsmith.`)
        void loadUsers(adminKey)
      }
    } catch (err) {
      setJobMessage(err instanceof Error ? err.message : 'Rollout failed')
    } finally {
      setRunningJob(false)
    }
  }

  const openActivity = async (userId: string) => {
    setSelectedUserId(userId)
    setActivityLoading(true)
    setError('')
    try {
      const result = await adminService.getUserActivity(adminKey, userId)
      setActivity(result)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load user activity')
    } finally {
      setActivityLoading(false)
    }
  }

  const signInAsUser = async (externalId: string) => {
    try {
      const response = await authService.authenticate(externalId)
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
      navigate('/')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in as user')
    }
  }

  return (
    <div className="min-h-screen bg-background pt-20 pb-12 text-text">
      <Navbar />
      <main className="mx-auto max-w-7xl px-4 md:px-8">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold">Admin Users & Activity</h1>
            <p className="mt-1 text-sm text-muted">Inspect all seeded users, segments, sessions, and event activity</p>
          </div>
          {adminKey && (
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-md bg-primary px-3.5 py-2 text-sm font-semibold text-white">
                Users & Activity
              </span>
              <Link
                to="/analytics"
                className="rounded-md border border-white/15 bg-surface px-3.5 py-2 text-sm font-medium text-white hover:border-primary"
              >
                Analytics
              </Link>
              <button onClick={lockAdmin} className="rounded-md bg-elevated px-3.5 py-2 text-sm hover:bg-surface">
                Lock Admin Key
              </button>
            </div>
          )}
        </div>

        {!adminKey ? (
          <form onSubmit={unlockAdmin} className="mt-8 max-w-md rounded-lg bg-surface p-6">
            <h2 className="text-xl font-bold">Enter Admin Key</h2>
            <p className="mt-2 text-sm text-muted">
              Uses your server <code className="rounded bg-elevated px-1 py-0.5">ADMIN_KEY</code> via <code className="rounded bg-elevated px-1 py-0.5">X-Admin-Key</code>. Stored only in this tab&apos;s sessionStorage.
            </p>
            <input
              type="password"
              value={keyInput}
              onChange={(event) => setKeyInput(event.target.value)}
              placeholder="Paste X-Admin-Key"
              className="mt-4 w-full rounded border border-elevated bg-elevated p-3"
            />
            {error && <p role="alert" className="mt-3 text-sm text-primary">{error}</p>}
            <button type="submit" className="mt-4 w-full rounded bg-primary py-3 font-bold">
              Unlock Dashboard
            </button>
          </form>
        ) : (
          <>
            <div className="mt-6 grid gap-4 lg:grid-cols-3">
              <div className="rounded-lg border border-white/10 bg-surface p-4 lg:col-span-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-base font-bold text-white">Feature Rollout & Flagsmith Sync</h2>
                    <p className="text-xs text-muted">Assign exact treatment / control percentages and push cohorts to self-hosted Flagsmith</p>
                  </div>
                  <div className="flex items-center gap-2 text-xs">
                    <span className={`rounded-full px-2.5 py-0.5 font-semibold ${flagsmithStatus === 'ok' ? 'bg-green-700/70 text-white' : 'bg-elevated text-muted'}`}>
                      Flagsmith: {flagsmithStatus}
                    </span>
                    {FLAGSMITH_DASHBOARD_URL && (
                      <a
                        href={FLAGSMITH_DASHBOARD_URL}
                        target="_blank"
                        rel="noreferrer"
                        className="rounded border border-white/15 bg-elevated px-2.5 py-1 font-medium text-white hover:border-primary"
                      >
                        Open Flagsmith UI ↗
                      </a>
                    )}
                  </div>
                </div>

                <div className="mt-4 grid gap-3 sm:grid-cols-4">
                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-[11px] font-semibold uppercase text-muted">Experiment Feature</label>
                    <select
                      value={selectedFeature}
                      onChange={(event) => setSelectedFeature(event.target.value)}
                      className="w-full rounded border border-white/15 bg-elevated px-3 py-2 text-xs text-white focus:border-primary focus:outline-none"
                    >
                      {EXPERIMENT_FEATURES.map((feat) => (
                        <option key={feat.id} value={feat.id} className="bg-surface text-white">
                          {feat.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold uppercase text-muted">Treatment %</label>
                    <input
                      type="number"
                      min={0}
                      max={100}
                      value={treatmentPct}
                      onChange={(event) => setTreatmentPct(Math.max(0, Math.min(100, Number(event.target.value))))}
                      className="w-full rounded border border-white/15 bg-elevated px-3 py-2 text-xs text-white focus:border-primary focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold uppercase text-muted">Control %</label>
                    <input
                      type="number"
                      min={0}
                      max={100}
                      value={controlPct}
                      onChange={(event) => setControlPct(Math.max(0, Math.min(100, Number(event.target.value))))}
                      className="w-full rounded border border-white/15 bg-elevated px-3 py-2 text-xs text-white focus:border-primary focus:outline-none"
                    />
                  </div>
                </div>

                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      value={rolloutBase}
                      onChange={(event) => setRolloutBase(event.target.value as 'total' | 'active')}
                      className="rounded border border-white/15 bg-elevated px-2.5 py-1.5 text-xs text-white"
                    >
                      <option value="total" className="bg-surface text-white">Base: Total Users</option>
                      <option value="active" className="bg-surface text-white">Base: Active Only</option>
                    </select>
                    <button
                      type="button"
                      disabled={runningJob}
                      onClick={() => void handleRollout(true)}
                      className="rounded border border-white/15 bg-elevated px-3 py-1.5 font-semibold text-white hover:border-primary disabled:opacity-50"
                    >
                      Preview Split
                    </button>
                    <button
                      type="button"
                      disabled={runningJob}
                      onClick={() => void handleRollout(false)}
                      className="rounded bg-primary px-3.5 py-1.5 font-bold text-white hover:bg-hover disabled:opacity-50"
                    >
                      Apply Rollout & Sync Flagsmith
                    </button>
                  </div>
                  <span className="text-muted">
                    Outside: {Math.max(0, 100 - treatmentPct - controlPct)}%
                    {lastSyncInfo ? ` · Last sync: ${lastSyncInfo}` : ''}
                  </span>
                </div>

                {rolloutPreview && (
                  <div className="mt-3 flex gap-4 rounded bg-elevated/60 px-3 py-2 text-xs">
                    <span className="text-green-400">Treatment: <strong>{rolloutPreview.treatment}</strong></span>
                    <span className="text-blue-400">Control: <strong>{rolloutPreview.control}</strong></span>
                    <span className="text-muted">Outside: <strong>{rolloutPreview.outside}</strong></span>
                  </div>
                )}
              </div>

              <div className="flex flex-col justify-between rounded-lg border border-white/10 bg-surface p-4">
                <div>
                  <h2 className="text-base font-bold text-white">Live Experiment Uplift</h2>
                  <p className="mt-1 text-3xl font-black text-white">
                    {liveUplift?.multiple !== null && liveUplift?.multiple !== undefined ? `${liveUplift.multiple.toFixed(2)}x` : '—'}
                  </p>
                  <p className="mt-1 text-xs text-muted">
                    Target: {liveUplift?.target ?? 10}x engagement/user vs control
                  </p>
                </div>
                <div className="mt-4 flex flex-wrap gap-2">
                  <Link
                    to="/analytics"
                    className="rounded bg-primary px-3 py-1.5 text-xs font-bold text-white hover:bg-hover"
                  >
                    Open Full Analytics →
                  </Link>
                  <button
                    type="button"
                    disabled={runningJob}
                    onClick={() => void runAdminOperation('recompute_scores')}
                    className="rounded bg-elevated px-3 py-1.5 text-xs font-semibold text-white hover:bg-primary disabled:opacity-50"
                  >
                    Recompute Scores
                  </button>
                  <button
                    type="button"
                    disabled={runningJob}
                    onClick={() => void runAdminOperation('flagsmith_sync')}
                    className="rounded bg-elevated px-3 py-1.5 text-xs font-semibold text-white hover:bg-primary disabled:opacity-50"
                  >
                    Sync Flagsmith
                  </button>
                  <button
                    type="button"
                    disabled={runningJob}
                    onClick={() => void runAdminOperation('refresh_analytics')}
                    className="rounded bg-elevated px-3 py-1.5 text-xs font-semibold text-white hover:bg-primary disabled:opacity-50"
                  >
                    Refresh Analytics
                  </button>
                </div>
                {jobMessage && <p className="mt-2 text-xs text-accent">{jobMessage}</p>}
              </div>
            </div>

            {data && (
              <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
                <div className="rounded-lg bg-surface p-4">
                  <p className="text-xs uppercase text-muted">Total Users</p>
                  <p className="mt-1 text-2xl font-bold">{data.summary.totalUsers}</p>
                </div>
                <div className="rounded-lg bg-surface p-4">
                  <p className="text-xs uppercase text-muted">Active Users</p>
                  <p className="mt-1 text-2xl font-bold">{data.summary.activeUsers}</p>
                </div>
                <div className="rounded-lg bg-surface p-4">
                  <p className="text-xs uppercase text-muted">Treatment</p>
                  <p className="mt-1 text-2xl font-bold text-green-400">{data.summary.treatmentUsers}</p>
                </div>
                <div className="rounded-lg bg-surface p-4">
                  <p className="text-xs uppercase text-muted">Control</p>
                  <p className="mt-1 text-2xl font-bold text-blue-400">{data.summary.controlUsers}</p>
                </div>
                <div className="rounded-lg bg-surface p-4">
                  <p className="text-xs uppercase text-muted">Outside</p>
                  <p className="mt-1 text-2xl font-bold text-muted">{data.summary.outsideUsers}</p>
                </div>
              </div>
            )}

            <div className="mt-6 flex flex-wrap gap-3 rounded-lg bg-surface p-4">
              <input
                value={search}
                onChange={(event) => { setSearch(event.target.value); setPage(1) }}
                placeholder="Search ID or name (e.g. mock-user-000001)"
                className="min-w-60 flex-1 rounded border border-elevated bg-elevated px-3 py-2 text-sm"
              />
              <select
                value={segment}
                onChange={(event) => { setSegmentFilter(event.target.value as Segment | ''); setPage(1) }}
                className="rounded border border-elevated bg-elevated px-3 py-2 text-sm"
              >
                <option value="">All segments</option>
                <option value="treatment">Treatment</option>
                <option value="control">Control</option>
                <option value="outside">Outside</option>
              </select>
              <select
                value={isActive}
                onChange={(event) => { setIsActiveFilter(event.target.value as 'true' | 'false' | ''); setPage(1) }}
                className="rounded border border-elevated bg-elevated px-3 py-2 text-sm"
              >
                <option value="">All activity</option>
                <option value="true">Active only</option>
                <option value="false">Inactive only</option>
              </select>
              <select
                value={region}
                onChange={(event) => { setRegionFilter(event.target.value); setPage(1) }}
                className="rounded border border-elevated bg-elevated px-3 py-2 text-sm"
              >
                {REGIONS.map((item) => (
                  <option key={item || 'all'} value={item}>{item ? `Region: ${item}` : 'All regions'}</option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => setRevealAll((prev) => !prev)}
                className="rounded border border-elevated px-3 py-2 text-sm hover:border-primary"
              >
                {revealAll ? 'Mask All IDs' : 'Reveal All IDs'}
              </button>
              <button onClick={() => void loadUsers(adminKey)} className="rounded bg-primary px-4 py-2 text-sm font-semibold">
                Refresh
              </button>
            </div>

            {error && <p role="alert" className="mt-4 text-sm text-primary">{error}</p>}

            <div className="mt-6 grid gap-6 lg:grid-cols-3">
              <div className="overflow-x-auto rounded-lg bg-surface lg:col-span-2">
                <table className="w-full text-left text-sm">
                  <thead className="bg-elevated text-xs uppercase text-muted">
                    <tr>
                      <th className="p-3">User & Credentials</th>
                      <th className="p-3">Region</th>
                      <th className="p-3">Segment</th>
                      <th className="p-3">Active</th>
                      <th className="p-3">Sessions</th>
                      <th className="p-3">Events</th>
                      <th className="p-3">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {loading && !data ? (
                      <tr><td colSpan={7} className="p-6 text-center text-muted">Loading users…</td></tr>
                    ) : data?.users.length ? (
                      data.users.map((user) => {
                        const isRevealed = revealAll || Boolean(revealedRows[user.externalId])
                        return (
                        <tr
                          key={user.externalId}
                          className={`border-t border-elevated ${selectedUserId === user.externalId ? 'bg-elevated/60' : ''}`}
                        >
                          <td className="p-3">
                            <div className="flex items-center gap-2">
                              <div>
                                <div className="font-semibold">{user.name}</div>
                                <div className="font-mono text-xs text-muted">
                                  ID: {isRevealed ? user.externalId : maskUserId(user.externalId)}
                                </div>
                                <div className="text-xs text-muted">
                                  PW: {isRevealed ? (user.hasPassword ? 'Set (scrypt hash)' : 'None (mock)') : '••••••••'}
                                </div>
                              </div>
                              <button
                                type="button"
                                title={isRevealed ? 'Hide ID & credential info' : 'Show ID & credential info'}
                                aria-label={isRevealed ? 'Hide ID and password info' : 'Show ID and password info'}
                                onClick={() => setRevealedRows((prev) => ({ ...prev, [user.externalId]: !isRevealed }))}
                                className="rounded bg-elevated px-2 py-1 text-xs hover:bg-primary"
                              >
                                {isRevealed ? '🙈' : '👁️'}
                              </button>
                            </div>
                          </td>
                          <td className="p-3">{user.region} · {user.deviceType}</td>
                          <td className="p-3">
                            <span className={`rounded px-2 py-0.5 text-xs font-semibold ${SEGMENT_BADGE[user.segment]}`}>
                              {user.segment}
                            </span>
                          </td>
                          <td className="p-3">{user.isActive ? 'Yes' : 'No'}</td>
                          <td className="p-3">{user.sessionCount} ({user.totalActiveSeconds}s)</td>
                          <td className="p-3">{user.eventCount}</td>
                          <td className="p-3">
                            <div className="flex gap-2">
                              <button
                                onClick={() => void openActivity(user.externalId)}
                                className="rounded bg-elevated px-2 py-1 text-xs hover:bg-primary"
                              >
                                Activity
                              </button>
                              <button
                                onClick={() => void signInAsUser(user.externalId)}
                                className="rounded border border-elevated px-2 py-1 text-xs hover:border-primary"
                              >
                                Sign in
                              </button>
                            </div>
                          </td>
                        </tr>
                        )
                      })
                    ) : (
                      <tr><td colSpan={7} className="p-6 text-center text-muted">No users match these filters.</td></tr>
                    )}
                  </tbody>
                </table>

                {data && (
                  <div className="flex items-center justify-between border-t border-elevated p-3 text-sm">
                    <span className="text-muted">
                      Page {data.pagination.page} of {data.pagination.totalPages} ({data.pagination.total} users)
                    </span>
                    <div className="flex gap-2">
                      <button
                        disabled={page <= 1}
                        onClick={() => setPage((prev) => Math.max(1, prev - 1))}
                        className="rounded bg-elevated px-3 py-1 disabled:opacity-40"
                      >
                        Prev
                      </button>
                      <button
                        disabled={page >= data.pagination.totalPages}
                        onClick={() => setPage((prev) => prev + 1)}
                        className="rounded bg-elevated px-3 py-1 disabled:opacity-40"
                      >
                        Next
                      </button>
                    </div>
                  </div>
                )}
              </div>

              <aside className="rounded-lg bg-surface p-4">
                <h2 className="text-lg font-bold">User Activity</h2>
                {!selectedUserId ? (
                  <p className="mt-3 text-sm text-muted">Select a user from the table to inspect sessions and events.</p>
                ) : activityLoading ? (
                  <p className="mt-3 text-sm text-muted">Loading activity for {selectedUserId}…</p>
                ) : activity ? (
                  <div className="mt-3 space-y-4 text-sm">
                    <div className="rounded bg-elevated p-3">
                      <div className="font-bold">{activity.user.name} ({activity.user.externalId})</div>
                      <div className="mt-1 text-xs text-muted">
                        {activity.user.country} · {activity.user.deviceType} · bucket {activity.user.bucket}
                      </div>
                      <div className="mt-2 grid grid-cols-3 gap-2 text-center text-xs">
                        <div className="rounded bg-surface p-2">
                          <div className="font-bold">{activity.stats.impressionCount}</div>
                          <div className="text-muted">Impressions</div>
                        </div>
                        <div className="rounded bg-surface p-2">
                          <div className="font-bold">{activity.stats.clickCount}</div>
                          <div className="text-muted">Clicks</div>
                        </div>
                        <div className="rounded bg-surface p-2">
                          <div className="font-bold">{activity.stats.detailOpenCount}</div>
                          <div className="text-muted">Details</div>
                        </div>
                      </div>
                    </div>

                    <div>
                      <h3 className="font-semibold">Recent Sessions ({activity.sessions.length})</h3>
                      <div className="mt-2 max-h-40 space-y-2 overflow-y-auto">
                        {activity.sessions.length ? activity.sessions.map((session) => (
                          <div key={session.sessionId} className="rounded bg-elevated p-2 text-xs">
                            <div className="flex justify-between">
                              <span className="font-mono">{session.sessionId.slice(0, 8)}…</span>
                              <span>{session.activeSeconds}s</span>
                            </div>
                            <div className="text-muted">{new Date(session.startedAt).toLocaleString()}</div>
                          </div>
                        )) : <p className="text-xs text-muted">No sessions recorded yet.</p>}
                      </div>
                    </div>

                    <div>
                      <h3 className="font-semibold">Recent Events ({activity.events.length})</h3>
                      <div className="mt-2 max-h-64 space-y-2 overflow-y-auto">
                        {activity.events.length ? activity.events.map((event) => (
                          <div key={event.eventId} className="rounded bg-elevated p-2 text-xs">
                            <div className="flex justify-between font-semibold">
                              <span>{event.eventType}</span>
                              <span className="text-muted">{event.railId ?? '-'}</span>
                            </div>
                            {event.itemKey && <div className="text-muted">Item: {event.itemKey}</div>}
                            <div className="text-muted">{new Date(event.occurredAt).toLocaleString()}</div>
                          </div>
                        )) : <p className="text-xs text-muted">No events recorded yet.</p>}
                      </div>
                    </div>
                  </div>
                ) : null}
              </aside>
            </div>
          </>
        )}
      </main>
    </div>
  )
}
