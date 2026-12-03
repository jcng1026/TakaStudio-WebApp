import { describe, expect, test } from 'vitest'
import {
  formatDate,
  formatDay,
  formatTime,
  formatWhen,
  fromStudioInput,
  studioDate,
  studioInstant,
  toStudioInput,
} from './dates'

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

describe('studio times (Asia/Kuala_Lumpur, UTC+8 all year)', () => {
  test('a studio date and time is one instant', () => {
    const iso = studioInstant('2026-12-10', '12:00')
    expect(iso).toBe('2026-12-10T12:00:00+08:00')
    expect(new Date(iso).toISOString()).toBe('2026-12-10T04:00:00.000Z')
  })

  test('instants are shown in studio time, around midnight too', () => {
    expect(formatTime('2026-12-10T04:00:00Z')).toBe('12:00')
    expect(formatTime('2026-12-31T16:30:00Z')).toBe('00:30')
    expect(formatDay('2026-12-31T16:30:00Z')).toBe('Fri 1 Jan 2027')
    expect(formatWhen('2026-12-10T04:00:00Z', '2026-12-10T07:00:00Z')).toBe(
      'Thu 10 Dec 2026, 12:00–15:00',
    )
  })

  test("the studio's date changes at midnight Malaysia time, not UTC", () => {
    expect(studioDate(new Date('2026-12-31T15:59:00Z'))).toBe('2026-12-31')
    expect(studioDate(new Date('2026-12-31T16:00:00Z'))).toBe('2027-01-01')
  })

  test('datetime-local values round-trip in studio time', () => {
    const instant = new Date('2026-12-04T10:00:00Z')
    expect(toStudioInput(instant)).toBe('2026-12-04T18:00')
    expect(new Date(fromStudioInput(toStudioInput(instant))).getTime()).toBe(instant.getTime())
  })
})
