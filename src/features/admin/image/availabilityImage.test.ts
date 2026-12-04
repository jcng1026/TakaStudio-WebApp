import { describe, expect, test } from 'vitest'
import type { Theme } from '../../catalog/api'
import type { Taken, TakenKind } from '../../calendar/month'
import { addDays, studioInstant } from '../../../lib/dates'
import { monthCells } from './availabilityImage'

const H = (h: number) => h * 60
const DECEMBER = { year: 2026, month: 12 }
const TODAY = '2026-12-04'
const theme = {
  id: 'id-xmas',
  slug: 'xmas',
  status: 'limited',
  available_from: null,
  available_to: '2026-12-20',
} as Theme
const taken = (date: string, from: string, to: string, kind: TakenKind): Taken => ({
  themeId: theme.id,
  start: studioInstant(date, from),
  end: to === '24:00' ? studioInstant(addDays(date, 1), '00:00') : studioInstant(date, to),
  kind,
})

const cells = monthCells(
  DECEMBER,
  theme,
  [
    taken('2026-12-05', '12:00', '14:00', 'reserved'),
    taken('2026-12-05', '15:00', '16:00', 'enquired'),
    taken('2026-12-06', '08:00', '23:00', 'reserved'),
    taken('2026-12-07', '12:00', '13:00', 'enquired'),
    taken('2026-12-08', '08:00', '09:00', 'reserved'),
    taken('2026-12-09', '20:00', '24:00', 'reserved'),
    { ...taken('2026-12-10', '12:00', '14:00', 'reserved'), themeId: 'other' },
  ],
  TODAY,
  H(10),
  H(22),
)
// December 2026 starts on a Tuesday, so the grid starts on Monday 30 November.
const cell = (day: number) => cells[day]

describe('monthCells', () => {
  test('whole weeks, Monday first, with other months and past days greyed out', () => {
    expect(cells).toHaveLength(35)
    expect(cells[0]).toEqual({ day: 30, kind: 'out', chips: [] })
    expect(cell(3)).toEqual({ day: 3, kind: 'out', chips: [] }) // yesterday
    expect(cell(4)).toEqual({ day: 4, kind: 'free', chips: [] }) // today
    expect(cells[32]).toEqual({ day: 1, kind: 'out', chips: [] }) // 1 January
  })

  test('days the theme is not running are closed', () => {
    expect(cell(20).kind).toBe('free')
    expect(cell(21)).toEqual({ day: 21, kind: 'closed', chips: [] })
  })

  test('partly booked days list reserved and enquired times, earliest first', () => {
    expect(cell(5)).toEqual({
      day: 5,
      kind: 'part',
      chips: [
        { text: '12:00–14:00', kind: 'reserved' },
        { text: '15:00–16:00', kind: 'enquired' },
      ],
    })
  })

  test('a day reserved across opening hours is full, with no chips', () => {
    expect(cell(6)).toEqual({ day: 6, kind: 'full', chips: [] })
  })

  test('enquired time alone leaves the day free but shows the time', () => {
    expect(cell(7)).toEqual({
      day: 7,
      kind: 'free',
      chips: [{ text: '12:00–13:00', kind: 'enquired' }],
    })
  })

  test('times are clipped to opening hours, and times outside them are dropped', () => {
    expect(cell(8)).toEqual({ day: 8, kind: 'free', chips: [] })
    expect(cell(9).chips).toEqual([{ text: '20:00–22:00', kind: 'reserved' }])
  })

  test("other themes' bookings do not count", () => {
    expect(cell(10)).toEqual({ day: 10, kind: 'free', chips: [] })
  })
})
