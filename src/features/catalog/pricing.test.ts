import { describe, expect, test } from 'vitest'
import { durationText, formatRinggit } from './pricing'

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
