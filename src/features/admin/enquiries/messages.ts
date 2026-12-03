import { formatDay, formatTime } from '../../../lib/dates'
import type { EnquiryStatusName } from '../../enquiry/enquiryApi'
import type { StatusLabel } from '../../catalog/themeStatus'

// Instagram message templates (spec 2.3): the studio copies a filled-in message and pastes it into the
// customer's DM. Templates never contain the address (AC-10).

export interface MessageValues {
  name: string
  handle: string
  startsAt: string
  endsAt: string
  total: number | null
  deadline: string | null
  statusLink: string
}

/** Fills {name} {handle} {date} {time} {total} {deadline} {status_link}; unknown placeholders stay as typed. */
export function fillTemplate(body: string, v: MessageValues): string {
  const values: Record<string, string> = {
    name: v.name,
    handle: `@${v.handle}`,
    date: formatDay(v.startsAt),
    time: `${formatTime(v.startsAt)}–${formatTime(v.endsAt)}`,
    total: v.total === null ? '' : String(v.total),
    deadline: v.deadline ? `${formatDay(v.deadline)}, ${formatTime(v.deadline)}` : '',
    status_link: v.statusLink,
  }
  return body.replace(/\{(\w+)\}/g, (match, key: string) => values[key] ?? match)
}

/** The customer's Instagram DM thread. Handles are already limited to [a-z0-9._] by the database. */
export function dmUrl(handle: string): string {
  return `https://ig.me/m/${encodeURIComponent(handle)}`
}

export function statusLink(origin: string, token: string): string {
  return `${origin}/s/${token}`
}

/** Default payment deadline: the configured number of hours from now, rounded up to the next hour. */
export function defaultDeadline(now: Date, hours: number): Date {
  const deadline = new Date(now.getTime() + hours * 3_600_000)
  if (deadline.getMinutes() || deadline.getSeconds() || deadline.getMilliseconds())
    deadline.setHours(deadline.getHours() + 1, 0, 0, 0)
  return deadline
}

export const ENQUIRY_STATUS: Record<EnquiryStatusName, StatusLabel> = {
  pending: { tone: 'st-warn', text: 'Pending' },
  approved: { tone: 'st-info', text: 'Approved' },
  payment_submitted: { tone: 'st-info', text: 'Payment submitted' },
  reserved: { tone: 'st-ok', text: 'Reserved' },
  awaiting_closeout: { tone: 'st-ok', text: 'Awaiting close-out' },
  done: { tone: '', text: 'Done' },
  no_show: { tone: 'st-bad', text: 'No-show' },
  rejected: { tone: 'st-bad', text: 'Rejected' },
  slot_taken: { tone: '', text: 'Slot taken' },
  expired: { tone: '', text: 'Expired' },
  cancelled: { tone: '', text: 'Cancelled' },
}
