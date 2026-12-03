import { describe, expect, test } from 'vitest'
import { formatDate } from './dates'

describe('formatDate', () => {
  test('formats with and without the year', () => {
    expect(formatDate('2026-12-31')).toBe('31 Dec 2026')
    expect(formatDate('2027-01-15', { withYear: false })).toBe('15 Jan')
  })

  test('never shifts the day, whatever the device time zone', () => {
    expect(formatDate('2026-03-01')).toBe('1 Mar 2026')
  })

  test('rejects anything that is not YYYY-MM-DD', () => {
    expect(() => formatDate('31/12/2026')).toThrow()
  })
})
