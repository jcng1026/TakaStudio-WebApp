import { formatDay, formatTime } from '../../../lib/dates'
import type { EnquiryStatusName } from '../../enquiry/enquiryApi'
import type { AdminEnquiry, EnquiryDetail } from './enquiriesApi'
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
  return fillPlaceholders(body, values)
}

/** Replaces {key} with its value; unknown placeholders stay as typed. */
function fillPlaceholders(body: string, values: Record<string, string>): string {
  return body.replace(/\{(\w+)\}/g, (match, key: string) => values[key] ?? match)
}

export interface LinkMessageValues {
  themes: string
  startsAt: string
  endsAt: string
  total: number | null
  expiresAt: string
  link: string
}

/** Fills a direct link message: {theme} {date} {time} {total} {expires} {link}. */
export function fillLinkTemplate(body: string, v: LinkMessageValues): string {
  return fillPlaceholders(body, {
    theme: v.themes,
    date: formatDay(v.startsAt),
    time: `${formatTime(v.startsAt)}–${formatTime(v.endsAt)}`,
    total: v.total === null ? '' : String(v.total),
    expires: `${formatDay(v.expiresAt)}, ${formatTime(v.expiresAt)}`,
    link: v.link,
  })
}

/** The customer's Instagram DM thread. Handles are already limited to [a-z0-9._] by the database. */
export function dmUrl(handle: string): string {
  return `https://ig.me/m/${encodeURIComponent(handle)}`
}

/** The placeholders every message shares; total and deadline are added per template. */
export function messageValues(e: AdminEnquiry, d: EnquiryDetail, link: string) {
  return {
    name: d.name,
    handle: e.ig_handle,
    startsAt: e.starts_at,
    endsAt: e.ends_at,
    statusLink: link,
  }
}

/** Opens the customer's DM and copies the message; returns whether the copy worked. */
export async function sendViaInstagram(message: string, handle: string): Promise<boolean> {
  window.open(dmUrl(handle), '_blank', 'noopener')
  try {
    await navigator.clipboard.writeText(message)
    return true
  } catch {
    return false
  }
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
