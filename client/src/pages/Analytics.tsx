import { useAppSelector } from '@/app/hooks'
import { Navbar } from '@/components/layout/Navbar'
import { appConfig } from '@/config/app.config'
import { selectAvgEngagementTimeBySegment, selectCtrByRailAndSegment, selectEventsByCountry, selectTotalEventsBySegment, selectUplift } from '@/features/metrics/selectors'

export function Analytics() {
  const events = useAppSelector((state) => state.metrics.events)
  const totals = useAppSelector(selectTotalEventsBySegment)
  const ctr = useAppSelector(selectCtrByRailAndSegment)
  const engagement = useAppSelector(selectAvgEngagementTimeBySegment)
  const countries = useAppSelector(selectEventsByCountry)
  const uplift = useAppSelector(selectUplift)
  const passed = uplift >= appConfig.upliftTarget
  const topRails = Object.entries(ctr).sort((a, b) => b[1].treatment - a[1].treatment).slice(0, 5)

  return (
    <div className="min-h-screen bg-background pt-20 text-text">
      <Navbar />
      <main className="mx-auto max-w-6xl px-4 md:px-8">
        <h1 className="text-3xl font-bold">Experiment analytics</h1>
        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {(['treatment', 'control'] as const).map((segment) => (
            <div key={segment} className="rounded-lg bg-surface p-5">
              <p className="capitalize text-muted">{segment}</p>
              <p className="mt-2 text-3xl font-bold">{totals[segment]} events</p>
              <p className="mt-1 text-sm text-muted">{engagement[segment].toFixed(2)} avg min</p>
            </div>
          ))}
          <div className={`rounded-lg p-5 ${passed ? 'bg-green-700' : 'bg-elevated'}`}>
            <p className="text-muted">Uplift multiple</p><p className="mt-2 text-4xl font-bold">{uplift.toFixed(2)}x</p>
            <p className="mt-1 text-sm">{passed ? 'Hypothesis passed' : `Target ${appConfig.upliftTarget}x not met`}</p>
          </div>
        </div>
        <section className="mt-8 grid gap-6 lg:grid-cols-2">
          <div className="overflow-hidden rounded-lg bg-surface">
            <h2 className="p-4 text-xl font-bold">Top rails</h2>
            <table className="w-full text-left"><thead className="bg-elevated text-sm text-muted"><tr><th className="p-3">Rail</th><th>Treatment CTR</th><th>Control CTR</th></tr></thead>
              <tbody>{topRails.map(([rail, values]) => <tr key={rail} className="border-t border-elevated"><td className="p-3">{rail}</td><td>{(values.treatment * 100).toFixed(2)}%</td><td>{(values.control * 100).toFixed(2)}%</td></tr>)}</tbody>
            </table>
          </div>
          <div className="rounded-lg bg-surface p-4">
            <h2 className="text-xl font-bold">Events by country</h2>
            {Object.entries(countries).map(([country, count]) => <div key={country} className="mt-3 flex items-center gap-3"><span className="w-28">{country}</span><div className="h-3 flex-1 rounded bg-elevated"><div className="h-3 rounded bg-primary" style={{ width: `${Math.min(100, count / Math.max(events.length, 1) * 100)}%` }} /></div><span>{count}</span></div>)}
          </div>
        </section>
      </main>
    </div>
  )
}
