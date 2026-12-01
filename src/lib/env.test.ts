import { describe, expect, test } from 'vitest'
import { readPublicEnv } from './env'

const URL = 'http://127.0.0.1:55321'
const KEY = 'sb_publishable_example'

describe('readPublicEnv', () => {
  test('returns the config when both values are present', () => {
    const result = readPublicEnv({
      VITE_SUPABASE_URL: URL,
      VITE_SUPABASE_PUBLISHABLE_KEY: KEY,
    })

    expect(result).toEqual({ ok: true, env: { supabaseUrl: URL, supabasePublishableKey: KEY } })
  })

  test('lists every missing value', () => {
    expect(readPublicEnv({})).toEqual({
      ok: false,
      missing: ['VITE_SUPABASE_URL', 'VITE_SUPABASE_PUBLISHABLE_KEY'],
    })
  })

  test('treats blank values as missing', () => {
    const result = readPublicEnv({ VITE_SUPABASE_URL: '  ', VITE_SUPABASE_PUBLISHABLE_KEY: KEY })

    expect(result).toEqual({ ok: false, missing: ['VITE_SUPABASE_URL'] })
  })

  test('ignores non-string values such as Vite booleans', () => {
    const result = readPublicEnv({ VITE_SUPABASE_URL: URL, VITE_SUPABASE_PUBLISHABLE_KEY: true })

    expect(result).toEqual({ ok: false, missing: ['VITE_SUPABASE_PUBLISHABLE_KEY'] })
  })
})
