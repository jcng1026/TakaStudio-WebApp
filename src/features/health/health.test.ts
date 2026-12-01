import { describe, expect, test } from 'vitest'
import { fetchHealth, parseHealth } from './health'

describe('parseHealth', () => {
  test('returns ok with the database time for a valid response', () => {
    const result = parseHealth({ status: 'ok', db_time: '2026-12-01T00:00:00+00:00' }, null)

    expect(result).toEqual({ ok: true, dbTime: '2026-12-01T00:00:00+00:00' })
  })

  test('reports the database as unreachable when the RPC returns an error', () => {
    const result = parseHealth(null, { message: 'connection refused' })

    expect(result).toEqual({ ok: false, message: 'Database unreachable' })
  })

  test.each([
    ['null', null],
    ['an array', [{ status: 'ok' }]],
    ['a wrong status', { status: 'down', db_time: '2026-12-01T00:00:00Z' }],
    ['a missing time', { status: 'ok' }],
    ['a non-string time', { status: 'ok', db_time: 42 }],
  ])('rejects %s as unexpected', (_label, data) => {
    expect(parseHealth(data, null)).toEqual({
      ok: false,
      message: 'Unexpected response from database',
    })
  })

  test('does not leak the raw database error message', () => {
    const result = parseHealth(null, { message: 'password authentication failed for user x' })

    expect(JSON.stringify(result)).not.toContain('password')
  })
})

describe('fetchHealth', () => {
  test('reports unreachable when the network call throws', async () => {
    const client = {
      rpc: () => Promise.reject(new TypeError('Failed to fetch')),
    }

    await expect(fetchHealth(client)).resolves.toEqual({
      ok: false,
      message: 'Database unreachable',
    })
  })
})
