import { useEffect, useState } from 'react'
import { publicEnv, supabase } from '../../lib/supabase'
import { formatDay, formatTime } from '../../lib/dates'
import { type ExpiryJob, fetchHealth, type HealthResult } from './health'

type HealthState = { phase: 'checking' } | { phase: 'done'; result: HealthResult }

function initialState(): HealthState {
  if (publicEnv.ok) return { phase: 'checking' }
  return {
    phase: 'done',
    result: { ok: false, message: `Not configured: missing ${publicEnv.missing.join(', ')}` },
  }
}

export function HealthPage() {
  const [state, setState] = useState<HealthState>(initialState)

  useEffect(() => {
    if (!supabase) return
    let isCurrent = true
    fetchHealth(supabase).then((result) => {
      if (isCurrent) setState({ phase: 'done', result })
    })
    return () => {
      isCurrent = false
    }
  }, [])

  return (
    <main className="mx-auto max-w-md px-6 py-16">
      <h1 className="text-2xl font-semibold">System health</h1>
      <dl className="mt-6 grid grid-cols-[auto_1fr] gap-x-6 gap-y-2" aria-live="polite">
        <dt className="text-neutral-500">App</dt>
        <dd>OK</dd>
        <dt className="text-neutral-500">Database</dt>
        <dd data-testid="db-status">
          <DatabaseStatus state={state} />
        </dd>
        {state.phase === 'done' && state.result.ok && (
          <>
            <dt className="text-neutral-500">Expiry job</dt>
            <dd data-testid="expiry-status">
              <ExpiryStatus job={state.result.expiryJob} />
            </dd>
          </>
        )}
      </dl>
    </main>
  )
}

function DatabaseStatus({ state }: { state: HealthState }) {
  if (state.phase === 'checking') return <span>Checking…</span>
  if (!state.result.ok) return <span className="text-red-700">{state.result.message}</span>
  return <span className="text-green-700">OK</span>
}

function ExpiryStatus({ job }: { job: ExpiryJob }) {
  if (!job.lastRunAt) return <span className="text-red-700">Never ran</span>
  const when = `${formatDay(job.lastRunAt)}, ${formatTime(job.lastRunAt)}`
  if (job.state === 'late') return <span className="text-red-700">Stopped · last ran {when}</span>
  return <span className="text-green-700">OK · last ran {formatTime(job.lastRunAt)}</span>
}
