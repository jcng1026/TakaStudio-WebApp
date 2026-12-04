import { describe, expect, test } from 'vitest'
import { addDays, studioInstant } from '../../../lib/dates'
import { layoutDay, weekRange, weekStart } from './week'

const DAY = '2026-12-12'
const ev = (id: string, from: string, to: string) => ({
  id,
  start: studioInstant(DAY, from),
  end: to === '24:00' ? studioInstant(addDays(DAY, 1), '00:00') : studioInstant(DAY, to),
})
const lanes = (events: ReturnType<typeof ev>[]) =>
  Object.fromEntries(layoutDay(events, DAY).map((p) => [p.item.id, [p.lane, p.lanes]]))

describe('weeks', () => {
  test('weeks start on Monday, including across a month and a year', () => {
    expect(weekStart('2026-12-04')).toBe('2026-11-30') // a Friday
    expect(weekStart('2026-11-30')).toBe('2026-11-30') // a Monday
    expect(weekStart('2027-01-03')).toBe('2026-12-28') // a Sunday
  })

  test('a week runs from Monday midnight to the next Monday midnight, Malaysia time', () => {
    const { from, to } = weekRange('2026-11-30')
    expect(new Date(from).toISOString()).toBe('2026-11-29T16:00:00.000Z')
    expect(new Date(to).toISOString()).toBe('2026-12-06T16:00:00.000Z')
  })
})

describe('layoutDay', () => {
  test('a lone booking takes the whole column', () => {
    expect(lanes([ev('a', '12:00', '14:00')])).toEqual({ a: [0, 1] })
  })

  test('overlapping bookings sit side by side; touching ones do not', () => {
    expect(
      lanes([ev('a', '12:00', '15:00'), ev('b', '13:00', '14:00'), ev('c', '15:00', '16:00')]),
    ).toEqual({ a: [0, 2], b: [1, 2], c: [0, 1] })
  })

  test('a freed lane is reused inside the same group', () => {
    expect(
      lanes([ev('a', '10:00', '18:00'), ev('b', '11:00', '12:00'), ev('c', '13:00', '14:00')]),
    ).toEqual({ a: [0, 2], b: [1, 2], c: [1, 2] })
  })

  test('only bookings starting that day, with midnight as the end of the day', () => {
    const placed = layoutDay(
      [
        ev('a', '20:00', '24:00'),
        { id: 'x', start: '2026-12-13T02:00:00Z', end: '2026-12-13T04:00:00Z' },
      ],
      DAY,
    )
    expect(placed.map((p) => [p.item.id, p.from, p.to])).toEqual([['a', 20 * 60, 24 * 60]])
  })

  test('no two overlapping bookings ever share a lane', () => {
    let seed = 7
    const random = () => (seed = (seed * 48271) % 2147483647) / 2147483647
    const time = (h: number) =>
      `${String(Math.floor(h / 2)).padStart(2, '0')}:${h % 2 ? '30' : '00'}`
    for (let run = 0; run < 300; run++) {
      const events = Array.from({ length: 1 + Math.floor(random() * 8) }, (_, i) => {
        const from = 20 + Math.floor(random() * 20) // half hours from 10:00
        const to = Math.min(from + 1 + Math.floor(random() * 6), 47)
        return ev(`e${i}`, time(from), time(to))
      })
      const placed = layoutDay(events, DAY)
      for (const p of placed) {
        expect(p.lane).toBeLessThan(p.lanes)
        for (const q of placed)
          if (p !== q && p.from < q.to && q.from < p.to) expect(p.lane).not.toBe(q.lane)
      }
    }
  })
})
