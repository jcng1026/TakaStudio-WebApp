import { describe, expect, test } from 'vitest'
import type { PackagePrice } from './api'
import { durationText, formatRinggit, startingPrice } from './pricing'

// Price rules themselves are tested in the database (supabase/tests/database/02_phase1_rules.test.sql).

describe('formatRinggit', () => {
  test('formats whole ringgit', () => {
    expect(formatRinggit(170)).toBe('RM170')
    expect(formatRinggit(1712)).toBe('RM1,712')
  })
})

describe('durationText', () => {
  test('describes hourly and fixed-length packages', () => {
    expect(durationText(null)).toBe('By the hour')
    expect(durationText(3)).toBe('3 hours')
  })
})

describe('startingPrice', () => {
  test('is the first package the database returns (Basic), or nothing when there are none', () => {
    const basic = { package_id: 'basic', adult: 170 } as PackagePrice
    const small = { package_id: 'small', adult: 328 } as PackagePrice

    expect(startingPrice([basic, small])).toBe(basic)
    expect(startingPrice([])).toBeUndefined()
  })
})
