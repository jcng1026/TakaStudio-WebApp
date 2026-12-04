// Week layout for the admin calendar (spec 1.5.5 "Phase 4 implementation decisions"): Monday-first weeks in
// Malaysia time, and side-by-side lanes for bookings that overlap on the same day so none hides another.
import { addDays, formatTime, studioDate, studioInstant } from '../../../lib/dates'
import { toMinutes } from '../../enquiry/timeSlots'

/** The Monday on or before a studio date. */
export function weekStart(date: string): string {
  const weekday = (new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7 // Monday = 0
  return addDays(date, -weekday)
}

export const weekDays = (monday: string) => Array.from({ length: 7 }, (_, i) => addDays(monday, i))

/** The week as instants: Monday 00:00 to the next Monday 00:00, Malaysia time. */
export function weekRange(monday: string): { from: string; to: string } {
  return { from: studioInstant(monday, '00:00'), to: studioInstant(addDays(monday, 7), '00:00') }
}

export interface Timed {
  start: string // ISO instant
  end: string
}

/** Minutes after midnight of the studio day `date`; a booking ending at midnight ends at 1440. */
export function minutesOn(event: Timed, date: string): { from: number; to: number } {
  const from = toMinutes(formatTime(event.start))
  const to = studioDate(new Date(event.end)) === date ? toMinutes(formatTime(event.end)) : 24 * 60
  return { from, to }
}

export interface Placed<T> {
  item: T
  from: number
  to: number
  lane: number
  lanes: number
}

/**
 * The events that start on `date`, each with a lane: events that overlap share the width of their group,
 * one lane each, so every event stays visible. Events that only touch (one ends as the next starts) do not
 * overlap.
 */
export function layoutDay<T extends Timed>(events: T[], date: string): Placed<T>[] {
  const placed = events
    .filter((e) => studioDate(new Date(e.start)) === date)
    .map((item) => ({ item, ...minutesOn(item, date), lane: 0, lanes: 1 }))
    .sort((a, b) => a.from - b.from || b.to - a.to)
  let group: typeof placed = []
  let groupEnd = -1
  const close = () => {
    const lanes = Math.max(1, ...group.map((p) => p.lane + 1))
    for (const p of group) p.lanes = lanes
  }
  for (const p of placed) {
    if (p.from >= groupEnd) {
      close()
      group = []
    }
    const laneEnds = new Map<number, number>()
    for (const q of group) laneEnds.set(q.lane, Math.max(laneEnds.get(q.lane) ?? 0, q.to))
    let lane = 0
    while ((laneEnds.get(lane) ?? -1) > p.from) lane++
    p.lane = lane
    group.push(p)
    groupEnd = Math.max(groupEnd, p.to)
  }
  close()
  return placed
}
