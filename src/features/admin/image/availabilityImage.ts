// The availability image (spec 1.5.5 "Availability image", TC-E2E-07): one theme's month as a 1080 x 1350 PNG
// for Instagram posts and DMs. Free, partly and fully booked days with the taken times; enquired time is
// dashed because it may free up. It never shows names. This file works out the cells; availabilityCanvas.ts
// draws them.
import { addDays } from '../../../lib/dates'
import type { Theme } from '../../catalog/api'
import {
  dayState,
  daysInMonth,
  isoDate,
  rangesOnDay,
  rangeText,
  type Month,
  type Taken,
  type TakenKind,
} from '../../calendar/month'
import { themesOnDate } from '../../enquiry/draft'

export const IMAGE_WIDTH = 1080
export const IMAGE_HEIGHT = 1350

export type CellKind = 'out' | 'closed' | 'free' | 'part' | 'full'

export interface Cell {
  day: number
  kind: CellKind
  chips: { text: string; kind: TakenKind }[]
}

/**
 * The month's cells, Monday first. Days of other months and days already past are 'out'; days the theme
 * is not running are 'closed'. Chips are taken times inside opening hours, earliest first.
 */
export function monthCells(
  m: Month,
  theme: Theme,
  taken: Taken[],
  today: string,
  opens: number,
  closes: number,
): Cell[] {
  const first = isoDate(m.year, m.month, 1)
  const lead = (new Date(`${first}T00:00:00Z`).getUTCDay() + 6) % 7
  const total = Math.ceil((lead + daysInMonth(m)) / 7) * 7
  return Array.from({ length: total }, (_, i) => {
    const date = addDays(first, i - lead)
    const day = Number(date.slice(8))
    if (!date.startsWith(first.slice(0, 8)) || date < today) return { day, kind: 'out', chips: [] }
    if (themesOnDate([theme], date).length === 0) return { day, kind: 'closed', chips: [] }
    const ranges = rangesOnDay(taken, theme.id, date)
      .map((r) => ({ ...r, from: Math.max(r.from, opens), to: Math.min(r.to, closes) }))
      .filter((r) => r.to > r.from)
    const state = dayState(ranges, opens, closes)
    return {
      day,
      kind: state,
      chips:
        state === 'full'
          ? []
          : ranges.map((r) => ({ text: rangeText(r.from, r.to), kind: r.kind })),
    }
  })
}
