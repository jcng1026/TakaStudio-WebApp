import { formatDate } from '../../lib/dates'
import type { Theme, ThemeStatus } from './api'

export interface StatusLabel {
  /** Design class for the status dot: st-ok, st-warn, st-info, st-bad or '' (neutral). */
  tone: 'st-ok' | 'st-warn' | 'st-info' | 'st-bad' | ''
  text: string
}

type Dated = Pick<Theme, 'status' | 'available_from' | 'available_to'>

/** Customer-facing label for a theme's lifecycle state (spec 1.5.5). */
export function statusLabel({ status, available_from, available_to }: Dated): StatusLabel {
  switch (status) {
    case 'active':
      return { tone: 'st-ok', text: 'Open' }
    case 'limited':
      return { tone: 'st-warn', text: `Until ${formatDate(available_to!, { withYear: false })}` }
    case 'upcoming':
      return {
        tone: 'st-info',
        text: available_from ? `From ${formatDate(available_from)}` : 'Upcoming',
      }
    case 'expired':
      return {
        tone: '',
        text: available_to ? `Ended ${formatDate(available_to, { withYear: false })}` : 'Ended',
      }
    default:
      return { tone: '', text: 'Not listed' }
  }
}

export const isBookable = (status: ThemeStatus): boolean =>
  status === 'active' || status === 'limited'

/** Days left in a running limited theme and how much of the run is left (0-1), from the database. */
export function runLeft({
  days_left,
  run_length_days,
}: Pick<Theme, 'days_left' | 'run_length_days'>): { days: number; fraction: number } | null {
  if (days_left == null) return null
  const total = run_length_days ?? days_left
  return { days: days_left, fraction: Math.min(1, Math.max(0, days_left / total)) }
}

/** When the theme can be booked, for the theme page: 'Open all year', 'Until 31 Dec 2026', '1 Oct to 30 Nov 2026'. */
export function availabilityText({ available_from: from, available_to: to }: Dated): string {
  if (from && to) return `${formatDate(from, { withYear: false })} to ${formatDate(to)}`
  if (to) return `Until ${formatDate(to)}`
  if (from) return `From ${formatDate(from)}`
  return 'Open all year'
}

/** The run of an upcoming or ended limited theme, for tiles: 'Runs 15 Jan to 28 Feb 2027.' */
export function runText(theme: Dated): string | null {
  if (!theme.available_from || !theme.available_to) return null
  const span = `${formatDate(theme.available_from, { withYear: false })} to ${formatDate(theme.available_to)}`
  if (theme.status === 'upcoming') return `Runs ${span}.`
  if (theme.status === 'expired') return `Ran ${span}. Still here to look at, no longer bookable.`
  return null
}

/** '01' */
export const setNumber = (n: number): string => String(n).padStart(2, '0')
