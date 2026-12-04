import { z } from 'zod'
import { friendlyError } from '../../../lib/dbErrors'
import { requireSupabase } from '../../../lib/supabase'

// Direct enquiry and reservation links (spec 1.5.5, 2.3 create_direct_link, AC-11, AC-12). Admins read
// public.direct_links by row-level security; links are made and withdrawn through database functions, which
// refuse reserved time (NT-22) and warn about other open links for the same time. Only a hash of each token is
// stored, so a link's address can be copied only when it is made.

const client = requireSupabase

export type LinkKind = 'enquiry' | 'reservation'

const linkRowSchema = z.object({
  id: z.string(),
  kind: z.enum(['enquiry', 'reservation']),
  package_id: z.string(),
  theme_ids: z.array(z.string()),
  starts_at: z.string(),
  ends_at: z.string(),
  ig_handle: z.string().nullable(),
  total: z.number().nullable(),
  expires_at: z.string(),
  opened_at: z.string().nullable(),
  used_at: z.string().nullable(),
  enquiry_id: z.string().nullable(),
  created_at: z.string(),
})
export type LinkRow = z.infer<typeof linkRowSchema>

const LIST_LIMIT = 50

/** The most recent links, newest first. */
export async function fetchLinks(): Promise<LinkRow[]> {
  const { data, error } = await client()
    .from('direct_links')
    .select(
      'id,kind,package_id,theme_ids,starts_at,ends_at,ig_handle,total,expires_at,opened_at,used_at,' +
        'enquiry_id,created_at',
    )
    .order('created_at', { ascending: false })
    .limit(LIST_LIMIT)
  if (error) throw error
  return z.array(linkRowSchema).parse(data)
}

export interface NewLink {
  kind: LinkKind
  packageId: string
  themeIds: string[]
  start: string
  end: string
  handle: string
  specialRequest: string
  total: number | null
  isPeopleRuleLifted: boolean
  /** Null uses the studio's default for the kind (studio_settings). */
  expiresAt: string | null
}

const createdSchema = z.object({ id: z.string(), token: z.string(), expires_at: z.string() })
export type CreatedLink = z.infer<typeof createdSchema>

/** Thrown when other unused links cover the same time on a shared theme; the admin may create it anyway. */
export class OpenLinkError extends Error {
  readonly count: number
  constructor(count: number) {
    super(
      count === 1
        ? 'Another open link covers this time.'
        : `${count} other open links cover this time.`,
    )
    this.count = count
  }
}

export async function createLink(link: NewLink, override: boolean): Promise<CreatedLink> {
  const { data, error } = await client().rpc('create_direct_link', {
    p_kind: link.kind,
    p_package_id: link.packageId,
    p_theme_ids: link.themeIds,
    p_start: link.start,
    p_end: link.end,
    p_ig_handle: link.handle.trim() || null,
    p_special_request: link.specialRequest.trim(),
    p_total: link.total,
    p_bypass_participant_limit: link.isPeopleRuleLifted,
    p_expires_at: link.expiresAt,
    p_override: override,
  })
  if (error) {
    if (error.message === 'OPEN_LINK_EXISTS') throw new OpenLinkError(Number(error.details) || 1)
    throw new Error(linkError(error))
  }
  return createdSchema.parse(data)
}

export async function deleteLink(id: string): Promise<void> {
  const { error } = await client().rpc('delete_direct_link', { p_link_id: id })
  if (error) throw new Error(linkError(error))
}

const LINK_ERRORS: Record<string, string> = {
  SLOT_RESERVED: 'This time is already reserved or blocked.',
  THEME_NOT_BOOKABLE: 'One of the themes is not open on this day.',
  PACKAGE: 'Pick a package.',
  THEMES: 'Pick the number of themes the package includes.',
  HANDLE: 'Instagram handles use letters, numbers, dots and underscores only.',
  SPECIAL_REQUEST: 'Keep the special request under 1000 characters.',
  TOTAL: 'Enter a price in whole ringgit.',
  EXPIRES: 'The link must expire within 30 days.',
  TIME_MISSING: 'Choose a date, start and end time.',
  TIME_GRID: 'Times start on the hour or half hour.',
  TOO_SHORT: 'The minimum booking is 1 hour.',
  SHORTER_THAN_PACKAGE: 'The booking is shorter than the package allows.',
  ONE_DAY: 'Start and end on the same day.',
  OUTSIDE_HOURS: 'This is outside opening hours.',
  IN_THE_PAST: 'Choose a time in the future.',
  NOT_FOUND: 'This link was already used or withdrawn.',
}

/** The message for a database error code, or null when there is none. */
export const linkErrorText = (code: string): string | null => LINK_ERRORS[code] ?? null

function linkError(error: { code?: string; message?: string; details?: string }): string {
  const code = error.message === 'VALIDATION' ? error.details : error.message
  return (code && LINK_ERRORS[code]) || friendlyError(error)
}

export type LinkState = 'used' | 'expired' | 'opened' | 'open'

export function linkState(link: LinkRow, now: Date = new Date()): LinkState {
  if (link.used_at) return 'used'
  if (Date.parse(link.expires_at) <= now.getTime()) return 'expired'
  return link.opened_at ? 'opened' : 'open'
}

export const linkUrl = (origin: string, link: Pick<CreatedLink, 'token'> & { kind: LinkKind }) =>
  `${origin}/${link.kind === 'enquiry' ? 'e' : 'r'}/${link.token}`
