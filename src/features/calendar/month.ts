// Month views of taken time (spec 1.5.5 "Public calendar" and "Availability image"). The database returns
// taken ranges (public.get_availability); these helpers lay them out per studio day. Malaysia keeps UTC+8 all
// year, so a studio date and time maps to one instant (lib/dates).
import { DATE_RE, formatTime, studioDate, studioInstant } from '../../lib/dates'
import type { Theme } from '../catalog/api'
import { fromMinutes, toMinutes } from '../enquiry/timeSlots'

export type TakenKind = 'enquired' | 'reserved'

export interface Taken {
  themeId: string
  start: string // ISO instant
  end: string
  kind: TakenKind
}

/** A taken range inside one studio day, in minutes after midnight. */
export interface DayRange {
  from: number
  to: number
  kind: TakenKind
}

export interface Month {
  year: number
  month: number // 1-12
}

const pad = (n: number) => String(n).padStart(2, '0')

export const isoDate = (year: number, month: number, day: number) =>
  `${year}-${pad(month)}-${pad(day)}`

/** '2027-01' or a date '2027-01-15' -> { year: 2027, month: 1 }; null when it is not one. */
export function parseMonth(value: string | null): Month | null {
  const m = /^(\d{4})-(\d{2})(?:-\d{2})?$/.exec(value ?? '')
  if (!m) return null
  const month = Number(m[2])
  return month >= 1 && month <= 12 ? { year: Number(m[1]), month } : null
}

export const monthKey = ({ year, month }: Month) => `${year}-${pad(month)}`

export function addMonths({ year, month }: Month, n: number): Month {
  const index = year * 12 + (month - 1) + n
  return { year: Math.floor(index / 12), month: (index % 12) + 1 }
}

export function daysInMonth({ year, month }: Month): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate()
}

/** The month as instants: from 00:00 on the 1st to 00:00 on the 1st of the next month, Malaysia time. */
export function monthRange(m: Month): { from: string; to: string } {
  const next = addMonths(m, 1)
  return {
    from: studioInstant(isoDate(m.year, m.month, 1), '00:00'),
    to: studioInstant(isoDate(next.year, next.month, 1), '00:00'),
  }
}

/** Weeks Monday to Sunday covering the month; days outside it are null. */
export function monthWeeks(m: Month): (string | null)[][] {
  const first = (new Date(Date.UTC(m.year, m.month - 1, 1)).getUTCDay() + 6) % 7 // Monday = 0
  const days = daysInMonth(m)
  const cells: (string | null)[] = [
    ...Array<null>(first).fill(null),
    ...Array.from({ length: days }, (_, i) => isoDate(m.year, m.month, i + 1)),
  ]
  while (cells.length % 7) cells.push(null)
  return Array.from({ length: cells.length / 7 }, (_, w) => cells.slice(w * 7, w * 7 + 7))
}

/** Taken time on one theme and studio day, earliest first. Bookings never cross midnight. */
export function rangesOnDay(taken: Taken[], themeId: string, date: string): DayRange[] {
  return taken
    .filter((t) => t.themeId === themeId && studioDate(new Date(t.start)) === date)
    .map((t) => ({
      from: toMinutes(formatTime(t.start)),
      to: studioDate(new Date(t.end)) === date ? toMinutes(formatTime(t.end)) : 24 * 60,
      kind: t.kind,
    }))
    .sort((a, b) => a.from - b.from || a.to - b.to)
}

/** The parts of opening hours that no reservation covers, as [from, to] minute pairs. */
export function freeRanges(ranges: DayRange[], opens: number, closes: number): [number, number][] {
  const free: [number, number][] = []
  let cursor = opens
  for (const r of ranges.filter((x) => x.kind === 'reserved')) {
    if (r.from > cursor) free.push([cursor, Math.min(r.from, closes)])
    cursor = Math.max(cursor, r.to)
    if (cursor >= closes) break
  }
  if (cursor < closes) free.push([cursor, closes])
  return free.filter(([a, b]) => b > a)
}

export type DayState = 'free' | 'part' | 'full'

/** Free (nothing reserved), part (some of opening hours reserved) or full (all of them). */
export function dayState(ranges: DayRange[], opens: number, closes: number): DayState {
  if (!ranges.some((r) => r.kind === 'reserved' && r.to > opens && r.from < closes)) return 'free'
  return freeRanges(ranges, opens, closes).length === 0 ? 'full' : 'part'
}

/** The state of the 30-minute slot starting at `minute`: reserved wins over enquired. */
export function slotKind(ranges: DayRange[], minute: number): TakenKind | null {
  const covering = ranges.filter((r) => r.from < minute + 30 && minute < r.to)
  if (covering.some((r) => r.kind === 'reserved')) return 'reserved'
  return covering.length ? 'enquired' : null
}

export const rangeText = (from: number, to: number) => `${fromMinutes(from)}–${fromMinutes(to)}`

export const isDate = (value: string | null): value is string => DATE_RE.test(value ?? '')

const MONTH_NAME = new Intl.DateTimeFormat('en-GB', {
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
})

/** 'January 2027'. */
export const monthLabel = (m: Month) =>
  MONTH_NAME.format(new Date(Date.UTC(m.year, m.month - 1, 1)))

/** Themes a visitor can look up on the calendar: listed and not ended. */
export const calendarThemes = (themes: Theme[]) =>
  themes.filter((t) => ['active', 'limited', 'upcoming'].includes(t.status))
