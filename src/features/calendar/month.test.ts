import { describe, expect, test } from 'vitest'
import {
  addMonths,
  dayState,
  freeRanges,
  monthRange,
  monthWeeks,
  parseMonth,
  rangesOnDay,
  slotKind,
  type DayRange,
  type Taken,
} from './month'

const H = (h: number) => h * 60
const OPENS = H(10)
const CLOSES = H(22)

describe('months', () => {
  test('TC-U-10: January 2027 runs from 1 to 31 January in Malaysia time', () => {
    const { from, to } = monthRange({ year: 2027, month: 1 })
    expect(new Date(from).toISOString()).toBe('2026-12-31T16:00:00.000Z')
    expect(new Date(to).toISOString()).toBe('2027-01-31T16:00:00.000Z')
  })

  test('adding months crosses years both ways', () => {
    expect(addMonths({ year: 2026, month: 12 }, 1)).toEqual({ year: 2027, month: 1 })
    expect(addMonths({ year: 2027, month: 1 }, -1)).toEqual({ year: 2026, month: 12 })
    expect(addMonths({ year: 2027, month: 3 }, -14)).toEqual({ year: 2026, month: 1 })
  })

  test('weeks start on Monday and pad the edges', () => {
    const weeks = monthWeeks({ year: 2026, month: 12 }) // 1 Dec 2026 is a Tuesday
    expect(weeks[0]).toEqual([
      null,
      '2026-12-01',
      '2026-12-02',
      '2026-12-03',
      '2026-12-04',
      '2026-12-05',
      '2026-12-06',
    ])
    expect(weeks.at(-1)).toEqual([
      '2026-12-28',
      '2026-12-29',
      '2026-12-30',
      '2026-12-31',
      null,
      null,
      null,
    ])
    expect(monthWeeks({ year: 2027, month: 2 })).toHaveLength(4) // Feb 2027 starts on a Monday
  })

  test('parses a month or a date, and nothing else', () => {
    expect(parseMonth('2027-01')).toEqual({ year: 2027, month: 1 })
    expect(parseMonth('2027-01-15')).toEqual({ year: 2027, month: 1 })
    expect(parseMonth('2027-13')).toBeNull()
    expect(parseMonth('soon')).toBeNull()
    expect(parseMonth(null)).toBeNull()
  })
})

describe('taken time on a day', () => {
  const taken: Taken[] = [
    {
      themeId: 'a',
      start: '2026-12-10T15:00:00+08:00',
      end: '2026-12-10T16:00:00+08:00',
      kind: 'reserved',
    },
    {
      themeId: 'a',
      start: '2026-12-10T10:00:00+08:00',
      end: '2026-12-10T12:30:00+08:00',
      kind: 'enquired',
    },
    {
      themeId: 'b',
      start: '2026-12-10T10:00:00+08:00',
      end: '2026-12-10T22:00:00+08:00',
      kind: 'reserved',
    },
    {
      themeId: 'a',
      start: '2026-12-11T10:00:00+08:00',
      end: '2026-12-11T11:00:00+08:00',
      kind: 'reserved',
    },
  ]

  test('keeps one theme and one studio day, earliest first', () => {
    expect(rangesOnDay(taken, 'a', '2026-12-10')).toEqual([
      { from: H(10), to: H(12.5), kind: 'enquired' },
      { from: H(15), to: H(16), kind: 'reserved' },
    ])
  })

  test('a booking late in the evening UTC still lands on its Malaysia day', () => {
    const late: Taken[] = [
      {
        themeId: 'a',
        start: '2026-12-10T13:00:00Z',
        end: '2026-12-10T14:00:00Z',
        kind: 'reserved',
      },
    ]
    expect(rangesOnDay(late, 'a', '2026-12-10')).toEqual([
      { from: H(21), to: H(22), kind: 'reserved' },
    ])
  })

  test('free time ignores enquiries, which can still be asked for', () => {
    const day = rangesOnDay(taken, 'a', '2026-12-10')
    expect(freeRanges(day, OPENS, CLOSES)).toEqual([
      [H(10), H(15)],
      [H(16), H(22)],
    ])
    expect(dayState(day, OPENS, CLOSES)).toBe('part')
    expect(dayState(rangesOnDay(taken, 'b', '2026-12-10'), OPENS, CLOSES)).toBe('full')
    expect(dayState([{ from: H(10), to: H(12), kind: 'enquired' }], OPENS, CLOSES)).toBe('free')
  })

  test('a slot is reserved, enquired or free', () => {
    const day = rangesOnDay(taken, 'a', '2026-12-10')
    expect(slotKind(day, H(15))).toBe('reserved')
    expect(slotKind(day, H(12))).toBe('enquired')
    expect(slotKind(day, H(12.5))).toBeNull()
  })
})

// Property: for any reservations, the free ranges and the reserved time together cover opening hours exactly
// once. A seeded generator keeps failures reproducible.
describe('free ranges over random days', () => {
  function random(seed: number) {
    let s = seed
    return () => {
      s = (s * 1103515245 + 12345) % 2 ** 31
      return s / 2 ** 31
    }
  }

  test('free and reserved time never overlap and cover opening hours', () => {
    const next = random(42)
    for (let run = 0; run < 2000; run++) {
      const ranges: DayRange[] = Array.from({ length: Math.floor(next() * 6) }, () => {
        const from = Math.floor(next() * 48) * 30
        const to = Math.min(from + (1 + Math.floor(next() * 12)) * 30, 24 * 60)
        const kind: DayRange['kind'] = next() < 0.7 ? 'reserved' : 'enquired'
        return { from, to, kind }
      }).sort((a, b) => a.from - b.from)
      const free = freeRanges(ranges, OPENS, CLOSES)
      for (let m = OPENS; m < CLOSES; m += 30) {
        const isFree = free.some(([a, b]) => a <= m && m < b)
        const isReserved = ranges.some((r) => r.kind === 'reserved' && r.from <= m && m < r.to)
        expect(isFree, `minute ${m} in ${JSON.stringify(ranges)}`).toBe(!isReserved)
      }
      expect(dayState(ranges, OPENS, CLOSES) === 'full').toBe(free.length === 0)
    }
  })
})
