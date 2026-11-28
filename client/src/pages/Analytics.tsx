import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAppSelector } from '@/app/hooks'
import { Navbar } from '@/components/layout/Navbar'
import { appConfig } from '@/config/app.config'
import { adminService } from '@/services/adminService'
import { isApiConfigured } from '@/services/apiService'
import {
  selectAvgEngagementTimeBySegment,
  selectCtrByRailAndSegment,
  selectEventsByCountry,
  selectTotalEventsBySegment,
  selectUplift,
} from '@/features/metrics/selectors'

const ADMIN_KEY_STORAGE = 'stage-admin-key'

interface ServerAnalyticsState {
  overview: Awaited<ReturnType<typeof adminService.getAnalyticsOverview>>
  funnel: Awaited<ReturnType<typeof adminService.getAnalyticsFunnel>>['rows']
  byRail: Awaited<ReturnType<typeof adminService.getAnalyticsByRail>>['rows']
  byCountry: Awaited<ReturnType<typeof adminService.getAnalyticsByCountry>>['rows']
}

export function Analytics() {
  const events = useAppSelector((state) => state.metrics.events)
  const totals = useAppSelector(selectTotalEventsBySegment)
  const ctr = useAppSelector(selectCtrByRailAndSegment)
  const engagement = useAppSelector(selectAvgEngagementTimeBySegment)
  const countries = useAppSelector(selectEventsByCountry)
  const localUplift = useAppSelector(selectUplift)

  const [adminKey, setAdminKey] = useState(() => sessionStorage.getItem(ADMIN_KEY_STORAGE) ?? '')
  const [keyInput, setKeyInput] = useState('')
  const [serverData, setServerData] = useState<ServerAnalyticsState | null>(null)
  const [serverError, setServerError] = useState('')

  useEffect(() => {
    if (!isApiConfigured || !adminKey) return
    let cancelled = false
    void (async () => {
      try {
        const [overview, funnel, byRail, byCountry] = await Promise.all([
          adminService.getAnalyticsOverview(adminKey),
          adminService.getAnalyticsFunnel(adminKey),
          adminService.getAnalyticsByRail(adminKey),
          adminService.getAnalyticsByCountry(adminKey),
        ])
        if (!cancelled) {
          setServerData({
            overview,
            funnel: funnel.rows,
            byRail: byRail.rows,
            byCountry: byCountry.rows,
          })
          setServerError('')
        }
      } catch (err) {
        if (!cancelled) {
          const message = err instanceof Error ? err.message : 'Unable to load server analytics'
          setServerError(message)
          if (message.toLowerCase().includes('forbidden') || message.toLowerCase().includes('unauthorized')) {
            sessionStorage.removeItem(ADMIN_KEY_STORAGE)
            setAdminKey('')
          }
        }
      }
    })()
    return () => {
      cancelled = true
    }
  }, [adminKey])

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
    setServerData(null)
  }

  const measuredUplift = serverData?.overview.upliftMultiple ?? localUplift
  const targetMultiple = serverData?.overview.targetMultiple ?? appConfig.upliftTarget
  const passed = measuredUplift >= targetMultiple

  const localTopRails = Object.entries(ctr).sort((a, b) => b[1].treatment - a[1].treatment).slice(0, 6)

  const serverRailMap = new Map<string, { treatment: number; control: number }>()
  if (serverData) {
    for (const row of serverData.byRail) {
      const entry = serverRailMap.get(row.rail_id) ?? { treatment: 0, control: 0 }
      if (row.segment === 'treatment' && row.ctr !== null) entry.treatment = row.ctr
      if (row.segment === 'control' && row.ctr !== null) entry.control = row.ctr
      serverRailMap.set(row.rail_id, entry)
    }
  }
  const topRails = serverData && serverRailMap.size
    ? [...serverRailMap.entries()].sort((a, b) => b[1].treatment - a[1].treatment).slice(0, 6)
    : localTopRails

  const serverCountryTotals = new Map<string, number>()
  if (serverData) {
    for (const row of serverData.byCountry) {
      serverCountryTotals.set(row.country, (serverCountryTotals.get(row.country) ?? 0) + Number(row.events))
    }
  }
  const countryEntries = serverData && serverCountryTotals.size
    ? [...serverCountryTotals.entries()].sort((a, b) => b[1] - a[1])
    : Object.entries(countries).sort((a, b) => b[1] - a[1])
  const maxCountryEvents = Math.max(...countryEntries.map(([, count]) => count), 1)

  const funnelStages = ['tile_impression', 'tile_hover', 'tile_click', 'detail_open'] as const
  const getFunnelCount = (segment: 'treatment' | 'control', stage: string) => {
    if (serverData) {
      return Number(serverData.funnel.find((row) => row.segment === segment && row.event_type === stage)?.count ?? 0)
    }
    return events.filter((event) => event.segment === segment && event.eventType === stage).length
  }

  return (
    <div className="min-h-screen bg-background pt-20 pb-12 text-text">
      <Navbar />
      <main className="mx-auto max-w-6xl px-4 md:px-8">
        {!adminKey ? (
          <form onSubmit={unlockAdmin} className="mx-auto mt-12 max-w-md rounded-xl border border-white/10 bg-surface p-7 shadow-2xl">
            <h1 className="text-2xl font-bold">Admin Analytics</h1>
            <p className="mt-2 text-sm text-muted">
              This section is restricted to administrators. Enter your <code className="rounded bg-elevated px-1.5 py-0.5 text-white">ADMIN_KEY</code> to unlock experiment analytics.
            </p>
            <input
              type="password"
              value={keyInput}
              onChange={(event) => setKeyInput(event.target.value)}
              placeholder="Paste X-Admin-Key"
              className="mt-4 w-full rounded-md border border-white/15 bg-elevated px-3.5 py-3 text-sm text-white placeholder:text-muted/70 focus:border-primary focus:outline-none"
            />
            {serverError && <p role="alert" className="mt-3 text-sm text-primary">{serverError}</p>}
            <button type="submit" className="mt-4 w-full rounded-md bg-primary py-3 text-sm font-bold text-white hover:bg-hover">
              Unlock Analytics
            </button>
          </form>
        ) : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h1 className="text-3xl font-bold tracking-tight">Experiment Analytics</h1>
                <p className="mt-1 text-sm text-muted">
                  {serverData ? 'Live PostgreSQL experiment telemetry' : 'Current session telemetry'}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <Link
                  to="/admin/users"
                  className="rounded-md border border-white/15 bg-surface px-3.5 py-2 text-sm font-medium text-white hover:border-primary"
                >
                  Users & Activity
                </Link>
                <span className="rounded-md bg-primary px-3.5 py-2 text-sm font-semibold text-white">
                  Analytics
                </span>
                <button
                  type="button"
                  onClick={lockAdmin}
                  className="rounded-md bg-elevated px-3.5 py-2 text-sm font-medium text-muted hover:text-white"
                >
                  Lock Admin Key
                </button>
              </div>
            </div>

            {serverError && <p className="mt-3 text-sm text-primary">{serverError}</p>}

            <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {(['treatment', 'control'] as const).map((segment) => {
                const segOverview = serverData?.overview[segment]
                const segCtr = serverData?.overview.ctr[segment]
                const segSec = serverData?.overview.engagementSecondsPerUser[segment]
                return (
                  <div key={segment} className="rounded-xl border border-white/10 bg-surface p-5">
                    <div className="flex items-center justify-between">
                      <p className="text-xs font-semibold uppercase tracking-wider text-muted">{segment}</p>
                      <span className={`h-2 w-2 rounded-full ${segment === 'treatment' ? 'bg-green-400' : 'bg-blue-400'}`} />
                    </div>
                    <p className="mt-2 text-3xl font-black text-white">
                      {serverData ? `${Number(segOverview?.users ?? 0)} users` : `${totals[segment]} events`}
                    </p>
                    <p className="mt-1 text-sm text-muted">
                      {serverData
                        ? `${(segSec ?? 0).toFixed(1)}s/user · CTR ${segCtr !== null && segCtr !== undefined ? `${(segCtr * 100).toFixed(2)}%` : '—'}`
                        : `${engagement[segment].toFixed(2)} avg min`}
                    </p>
                  </div>
                )
              })}

              <div className={`rounded-xl border p-5 sm:col-span-2 ${passed ? 'border-green-500/40 bg-green-900/30' : 'border-white/10 bg-elevated/70'}`}>
                <p className="text-xs font-semibold uppercase tracking-wider text-muted">Engagement Uplift Multiple</p>
                <div className="mt-2 flex items-baseline gap-3">
                  <p className="text-4xl font-black text-white">{measuredUplift.toFixed(2)}x</p>
                  <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${passed ? 'bg-green-600 text-white' : 'bg-primary/20 text-primary'}`}>
                    {passed ? 'Hypothesis Passed' : `Target ${targetMultiple}x`}
                  </span>
                </div>
                <p className="mt-1 text-sm text-muted">
                  Compares treatment engagement per user against control cohort.
                </p>
              </div>
            </div>

            <section className="mt-8 rounded-xl border border-white/10 bg-surface p-5">
              <h2 className="text-lg font-bold">Engagement Funnel</h2>
              <div className="mt-4 grid gap-4 sm:grid-cols-4">
                {funnelStages.map((stage) => {
                  const tCount = getFunnelCount('treatment', stage)
                  const cCount = getFunnelCount('control', stage)
                  return (
                    <div key={stage} className="rounded-lg bg-elevated/60 p-4">
                      <p className="text-xs font-semibold uppercase tracking-wide text-muted">{stage.replace('_', ' ')}</p>
                      <div className="mt-2 flex items-baseline justify-between">
                        <span className="text-xs text-green-400">Treatment</span>
                        <span className="text-lg font-bold text-white">{tCount}</span>
                      </div>
                      <div className="mt-1 flex items-baseline justify-between">
                        <span className="text-xs text-blue-400">Control</span>
                        <span className="text-lg font-bold text-white">{cCount}</span>
                      </div>
                    </div>
                  )
                })}
              </div>
            </section>

            <section className="mt-8 grid gap-6 lg:grid-cols-2">
              <div className="overflow-hidden rounded-xl border border-white/10 bg-surface">
                <h2 className="p-4 text-lg font-bold">Top Rails CTR</h2>
                <table className="w-full text-left text-sm">
                  <thead className="bg-elevated text-xs uppercase text-muted">
                    <tr>
                      <th className="p-3">Rail</th>
                      <th className="p-3">Treatment CTR</th>
                      <th className="p-3">Control CTR</th>
                    </tr>
                  </thead>
                  <tbody>
                    {topRails.length ? topRails.map(([rail, values]) => (
                      <tr key={rail} className="border-t border-white/5">
                        <td className="p-3 font-medium">{rail}</td>
                        <td className="p-3 text-green-400">{(values.treatment * 100).toFixed(2)}%</td>
                        <td className="p-3 text-blue-400">{(values.control * 100).toFixed(2)}%</td>
                      </tr>
                    )) : (
                      <tr><td colSpan={3} className="p-6 text-center text-muted">No rail telemetry yet.</td></tr>
                    )}
                  </tbody>
                </table>
              </div>

              <div className="rounded-xl border border-white/10 bg-surface p-4">
                <h2 className="text-lg font-bold">Events by Country</h2>
                <div className="mt-3 space-y-3">
                  {countryEntries.length ? countryEntries.map(([country, count]) => (
                    <div key={country} className="flex items-center gap-3 text-sm">
                      <span className="w-32 truncate text-muted">{country}</span>
                      <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-elevated">
                        <div
                          className="h-full rounded-full bg-primary transition-all duration-500"
                          style={{ width: `${Math.min(100, (count / maxCountryEvents) * 100)}%` }}
                        />
                      </div>
                      <span className="w-12 text-right font-mono text-xs">{count}</span>
                    </div>
                  )) : (
                    <p className="py-4 text-center text-sm text-muted">No country events yet.</p>
                  )}
                </div>
              </div>
            </section>
          </>
        )}
      </main>
    </div>
  )
}
