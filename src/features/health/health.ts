export type HealthResult = { ok: true; dbTime: string } | { ok: false; message: string }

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
  return { ok: true, dbTime: data.db_time }
}

export async function fetchHealth(client: HealthRpcClient): Promise<HealthResult> {
  try {
    const { data, error } = await client.rpc('health')
    return parseHealth(data, error)
  } catch {
    return { ok: false, message: UNREACHABLE }
  }
}
