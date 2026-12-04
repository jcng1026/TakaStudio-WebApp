import { z } from 'zod'
import { friendlyError } from '../../../lib/dbErrors'
import { requireSupabase } from '../../../lib/supabase'
import { enquiryStatusSchema, type EnquiryStatusName } from '../../enquiry/enquiryApi'

// The admin calendar (spec 1.5.5 "Phase 4 implementation decisions", 2.3 create_time_block): enquiries that hold or ask for
// time, and studio time blocks, for one week. Admins read both tables by row-level security; blocks are
// created and deleted through database functions that check for reserved time.

const client = requireSupabase

/** Statuses shown on the calendar: open enquiries and bookings that took place. */
const CALENDAR_STATUSES: EnquiryStatusName[] = [
  'pending',
  'approved',
  'payment_submitted',
  'reserved',
  'awaiting_closeout',
  'done',
]

const themeRefSchema = z.object({ id: z.string(), title: z.string() })
export type ThemeRef = z.infer<typeof themeRefSchema>

export type EventTone = 'res' | 'apr' | 'enq' | 'blk'

export interface CalendarEvent {
  id: string
  kind: 'enquiry' | 'block'
  tone: EventTone
  /** '@handle' for an enquiry, 'Blocked' for a time block. */
  title: string
  status: EnquiryStatusName | null
  note: string
  themes: ThemeRef[]
  start: string
  end: string
  /** Overlaps another enquiry or a time block (enquiries only). */
  isClash: boolean
}

const TONE: Partial<Record<EnquiryStatusName, EventTone>> = {
  pending: 'enq',
  approved: 'apr',
  payment_submitted: 'apr',
  reserved: 'res',
  awaiting_closeout: 'res',
  done: 'res',
}

const enquiryRowSchema = z.object({
  id: z.string(),
  status: enquiryStatusSchema,
  starts_at: z.string(),
  ends_at: z.string(),
  ig_handle: z.string(),
  overlap_count: z.number().nullable(),
  enquiry_themes: z.array(z.object({ theme: themeRefSchema })),
})

const blockRowSchema = z.object({
  id: z.string(),
  starts_at: z.string(),
  ends_at: z.string(),
  note: z.string(),
  time_block_themes: z.array(z.object({ theme: themeRefSchema })),
})

/** Everything that overlaps [from, to): enquiries and time blocks, earliest first. */
export async function fetchCalendar(from: string, to: string): Promise<CalendarEvent[]> {
  const [enquiries, blocks] = await Promise.all([
    client()
      .from('enquiries')
      .select(
        'id,status,starts_at,ends_at,ig_handle,overlap_count,enquiry_themes(theme:themes(id,title))',
      )
      .in('status', CALENDAR_STATUSES)
      .lt('starts_at', to)
      .gt('ends_at', from),
    client()
      .from('time_blocks')
      .select('id,starts_at,ends_at,note,time_block_themes(theme:themes(id,title))')
      .lt('starts_at', to)
      .gt('ends_at', from),
  ])
  if (enquiries.error) throw enquiries.error
  if (blocks.error) throw blocks.error
  const events: CalendarEvent[] = [
    ...z
      .array(enquiryRowSchema)
      .parse(enquiries.data)
      .map((e) => ({
        id: e.id,
        kind: 'enquiry' as const,
        tone: TONE[e.status] ?? 'enq',
        title: `@${e.ig_handle}`,
        status: e.status,
        note: '',
        themes: e.enquiry_themes.map((t) => t.theme),
        start: e.starts_at,
        end: e.ends_at,
        isClash: (e.overlap_count ?? 0) > 0,
      })),
    ...z
      .array(blockRowSchema)
      .parse(blocks.data)
      .map((b) => ({
        id: b.id,
        kind: 'block' as const,
        tone: 'blk' as const,
        title: 'Blocked',
        status: null,
        note: b.note,
        themes: b.time_block_themes.map((t) => t.theme),
        start: b.starts_at,
        end: b.ends_at,
        isClash: false,
      })),
  ]
  return events.sort((a, b) => a.start.localeCompare(b.start))
}

/** Themes the studio can block or filter by: everything not in the bin, in set order. */
export async function fetchCalendarThemes(): Promise<ThemeRef[]> {
  const { data, error } = await client()
    .from('themes')
    .select('id,title')
    .is('deleted_at', null)
    .order('set_no')
  if (error) throw error
  return z.array(themeRefSchema).parse(data)
}

const BLOCK_ERRORS: Record<string, string> = {
  SLOT_RESERVED: 'Part of this time is already reserved or blocked on one of these themes.',
  TIME_GRID: 'Pick times on the half hour.',
  TOO_SHORT: 'The end must be after the start.',
  ONE_DAY: 'A block cannot run past midnight. Block each day separately.',
  THEMES: 'Pick at least one theme.',
}

function blockError(error: { code?: string; message?: string; details?: string }): string {
  const code = error.message === 'VALIDATION' ? error.details : error.message
  return (code && BLOCK_ERRORS[code]) || friendlyError(error)
}

export async function createTimeBlock(
  themeIds: string[],
  start: string,
  end: string,
  note: string,
): Promise<void> {
  const { error } = await client().rpc('create_time_block', {
    p_theme_ids: themeIds,
    p_start: start,
    p_end: end,
    p_note: note,
  })
  if (error) throw new Error(blockError(error))
}

export async function deleteTimeBlock(id: string): Promise<void> {
  const { error } = await client().rpc('delete_time_block', { p_block_id: id })
  if (error) throw new Error(blockError(error))
}
