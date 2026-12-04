// The expiry job runs every minute (pg_cron); a heartbeat older than this means it has stopped (FMEA).
const JOB_LATE_AFTER_MS = 5 * 60_000

export interface ExpiryJob {
  state: 'ok' | 'late' | 'never'
  lastRunAt: string | null
}

export type HealthResult =
  { ok: true; dbTime: string; expiryJob: ExpiryJob } | { ok: false; message: string }

interface RpcError {
  message: string
}

interface HealthRpcClient {
  rpc: (fn: 'health') => PromiseLike<{ data: unknown; error: RpcError | null }>
}

const UNREACHABLE = 'Database unreachable'
const UNEXPECTED = 'Unexpected response from database'

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/** Turns the raw health() RPC response into a result the page can show. */
export function parseHealth(data: unknown, error: RpcError | null): HealthResult {
  if (error) return { ok: false, message: UNREACHABLE }
  if (!isRecord(data) || data.status !== 'ok' || typeof data.db_time !== 'string') {
    return { ok: false, message: UNEXPECTED }
  }
  const ranAt = data.expiry_job_ran_at ?? null
  if (ranAt !== null && typeof ranAt !== 'string') return { ok: false, message: UNEXPECTED }
  return { ok: true, dbTime: data.db_time, expiryJob: expiryJob(data.db_time, ranAt) }
}

function expiryJob(dbTime: string, lastRunAt: string | null): ExpiryJob {
  if (lastRunAt === null) return { state: 'never', lastRunAt }
  const age = Date.parse(dbTime) - Date.parse(lastRunAt)
  return { state: age <= JOB_LATE_AFTER_MS ? 'ok' : 'late', lastRunAt }
}

export async function fetchHealth(client: HealthRpcClient): Promise<HealthResult> {
  try {
    const { data, error } = await client.rpc('health')
    return parseHealth(data, error)
  } catch {
    return { ok: false, message: UNREACHABLE }
  }
}
