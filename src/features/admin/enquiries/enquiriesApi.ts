import { z } from 'zod'
import { friendlyError } from '../../../lib/dbErrors'
import { requireSupabase } from '../../../lib/supabase'
import {
  enquiryStatusSchema,
  priceLineSchema,
  type EnquiryStatusName,
} from '../../enquiry/enquiryApi'

// Admin side of enquiries (spec 2.3 admin, AC-06 to AC-08). The list reads public.enquiries (admins only
// by RLS); customer details come from admin_enquiry_detail(), which logs every view.

const client = requireSupabase

export type EnquiryGroup = 'review' | 'approved' | 'reserved' | 'closed'

export const GROUP_STATUSES: Record<EnquiryGroup, EnquiryStatusName[]> = {
  review: ['pending'],
  approved: ['approved', 'payment_submitted'],
  reserved: ['reserved', 'awaiting_closeout'],
  closed: ['done', 'no_show', 'rejected', 'slot_taken', 'expired', 'cancelled'],
}

const adminEnquirySchema = z.object({
  id: z.string(),
  status: enquiryStatusSchema,
  starts_at: z.string(),
  ends_at: z.string(),
  ig_handle: z.string(),
  people: z.number(),
  students: z.number(),
  appliances: z.string(),
  special_request: z.string(),
  quote: z.object({ lines: z.array(priceLineSchema), total: z.number() }),
  price_lines: z.array(priceLineSchema).nullable(),
  total: z.number().nullable(),
  payment_deadline: z.string().nullable(),
  rejection_reason: z.string().nullable(),
  submitted_at: z.string(),
  version: z.number(),
  overlap_count: z.number().nullable(),
  returning_count: z.number().nullable(),
  package: z.object({ name: z.string(), duration_hours: z.number().nullable() }),
  enquiry_themes: z.array(
    z.object({
      acknowledged_partial: z.boolean(),
      theme: z.object({
        id: z.string(),
        title: z.string(),
        theme_photos: z.array(z.object({ storage_path: z.string(), position: z.number() })),
      }),
    }),
  ),
})
export type AdminEnquiry = z.infer<typeof adminEnquirySchema>

const SELECT =
  'id,status,starts_at,ends_at,ig_handle,people,students,appliances,special_request,quote,price_lines,' +
  'total,payment_deadline,rejection_reason,submitted_at,version,overlap_count,returning_count,' +
  'package:packages(name,duration_hours),' +
  'enquiry_themes(acknowledged_partial,theme:themes(id,title,theme_photos(storage_path,position)))'

const LIST_LIMIT = 200

/** One tab of the enquiry list. Open work is sorted by date; closed enquiries newest first. */
export async function fetchEnquiries(group: EnquiryGroup): Promise<AdminEnquiry[]> {
  const closed = group === 'closed'
  const { data, error } = await client()
    .from('enquiries')
    .select(SELECT)
    .in('status', GROUP_STATUSES[group])
    .order(closed ? 'submitted_at' : 'starts_at', { ascending: !closed })
    .limit(LIST_LIMIT)
  if (error) throw error
  return z.array(adminEnquirySchema).parse(data)
}

/** How many enquiries each open tab holds. */
export async function fetchGroupCounts(): Promise<Record<EnquiryGroup, number>> {
  const open = [...GROUP_STATUSES.review, ...GROUP_STATUSES.approved, ...GROUP_STATUSES.reserved]
  const { data, error } = await client().from('enquiries').select('status').in('status', open)
  if (error) throw error
  const rows = z.array(z.object({ status: enquiryStatusSchema })).parse(data)
  const count = (g: EnquiryGroup) => rows.filter((r) => GROUP_STATUSES[g].includes(r.status)).length
  return {
    review: count('review'),
    approved: count('approved'),
    reserved: count('reserved'),
    closed: 0,
  }
}

export async function fetchEnquiry(id: string): Promise<AdminEnquiry> {
  const { data, error } = await client().from('enquiries').select(SELECT).eq('id', id).single()
  if (error) throw error
  return adminEnquirySchema.parse(data)
}

const detailSchema = z.object({
  name: z.string(),
  phone: z.string().nullable(),
  nsfw_level: z.enum(['slight', 'moderate', 'heavy']).nullable(),
  status_token: z.string(),
  participants: z.array(
    z.object({
      nickname: z.string(),
      role: z.enum(['model', 'photographer', 'helper']),
      is_student: z.boolean(),
    }),
  ),
  reference_images: z.array(z.string()),
  history: z.object({ enquiries: z.number(), done: z.number(), no_shows: z.number() }),
  collisions: z.array(
    z.object({
      enquiry_id: z.string(),
      ig_handle: z.string(),
      status: enquiryStatusSchema,
      kind: z.enum(['enquired', 'reserved']),
      theme_title: z.string(),
      starts_at: z.string(),
      ends_at: z.string(),
      acknowledged: z.boolean(),
    }),
  ),
})
export type EnquiryDetail = z.infer<typeof detailSchema>

/** Customer details, participants and collisions. The database logs every call (AC-15). */
export async function fetchEnquiryDetail(id: string): Promise<EnquiryDetail> {
  const { data, error } = await client().rpc('admin_enquiry_detail', { p_enquiry_id: id })
  if (error) throw new Error(enquiryError(error))
  return detailSchema.parse(data)
}

const SIGNED_URL_SECONDS = 600

/** Short-lived links to the private reference images. */
export async function signedImageUrls(paths: string[]): Promise<string[]> {
  if (paths.length === 0) return []
  const { data, error } = await client()
    .storage.from('uploads')
    .createSignedUrls(paths, SIGNED_URL_SECONDS)
  if (error) throw error
  return data.flatMap((d) => (d.signedUrl ? [d.signedUrl] : []))
}

const templateSchema = z.object({
  key: z.enum(['received', 'approved', 'rejected']),
  body: z.string(),
})
export type MessageTemplate = z.infer<typeof templateSchema>

export async function fetchTemplates(): Promise<Record<MessageTemplate['key'], string>> {
  const { data, error } = await client().from('message_templates').select('key,body')
  if (error) throw error
  const rows = z.array(templateSchema).parse(data)
  const body = (key: MessageTemplate['key']) => rows.find((r) => r.key === key)?.body ?? ''
  return { received: body('received'), approved: body('approved'), rejected: body('rejected') }
}

export interface LineItem {
  reason: string
  amount: number
}

export async function approveEnquiry(
  enquiry: AdminEnquiry,
  lineItems: LineItem[],
  paymentDeadline: string,
): Promise<void> {
  const { error } = await client().rpc('approve_enquiry', {
    p_enquiry_id: enquiry.id,
    p_version: enquiry.version,
    p_line_items: lineItems,
    p_payment_deadline: paymentDeadline,
  })
  if (error) throw new Error(enquiryError(error))
}

export async function rejectEnquiry(enquiry: AdminEnquiry, reason: string): Promise<void> {
  const { error } = await client().rpc('reject_enquiry', {
    p_enquiry_id: enquiry.id,
    p_version: enquiry.version,
    p_reason: reason,
  })
  if (error) throw new Error(enquiryError(error))
}

const ENQUIRY_ERRORS: Record<string, string> = {
  INVALID_STATE: 'This enquiry is no longer waiting for review. Reload to see its status.',
  OVERLAP_APPROVED:
    'An overlapping enquiry is already approved. Wait until it is paid or expires, or reject this one.',
  SLOT_RESERVED: 'One of the themes is now reserved for this time.',
  DEADLINE_PAST: 'The payment deadline must be in the future.',
  INVALID_LINE_ITEMS: 'Each line item needs a reason and a whole ringgit amount.',
  NEGATIVE_TOTAL: 'The total cannot be below RM0.',
  REASON_REQUIRED: 'Write a reason. The customer sees it on their status page.',
}

function enquiryError(error: { code?: string; message?: string }): string {
  return (error.message && ENQUIRY_ERRORS[error.message]) || friendlyError(error)
}
