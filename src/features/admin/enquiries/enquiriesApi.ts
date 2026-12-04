import { useQuery } from '@tanstack/react-query'
import { z } from 'zod'
import { friendlyError } from '../../../lib/dbErrors'
import { requireSupabase } from '../../../lib/supabase'
import {
  enquiryStatusSchema,
  priceLineSchema,
  type EnquiryStatusName,
} from '../../enquiry/enquiryApi'

// Admin side of enquiries (spec 2.3 admin, AC-06 to AC-09, AC-17). The list reads public.enquiries and
// public.charges (admins only by RLS); customer details come from admin_enquiry_detail(), which logs every view.
// Every change goes through a database function that checks the version and the state.

const client = requireSupabase

export type EnquiryGroup = 'review' | 'check' | 'approved' | 'reserved' | 'closed'

// "To check" is every enquiry with a receipt waiting (public.needs_check): payment_submitted, and reserved
// bookings whose booking or extension charge has a receipt uploaded. The others are plain status groups.
export const GROUP_STATUSES: Record<EnquiryGroup, EnquiryStatusName[]> = {
  review: ['pending'],
  check: ['payment_submitted', 'reserved', 'awaiting_closeout'],
  approved: ['approved'],
  reserved: ['reserved', 'awaiting_closeout'],
  closed: ['done', 'no_show', 'rejected', 'slot_taken', 'expired', 'cancelled'],
}

/** Statuses in which charges can still be paid and the booking cancelled. */
export const ACTIVE_STATUSES: EnquiryStatusName[] = [
  'approved',
  'payment_submitted',
  'reserved',
  'awaiting_closeout',
]

const chargeSchema = z.object({
  id: z.string(),
  kind: z.enum(['booking', 'extension']),
  label: z.string(),
  amount: z.number(),
  status: z.enum(['unpaid', 'proof_uploaded', 'paid', 'void']),
  method: z.enum(['duitnow', 'cash']).nullable(),
  paid_at: z.string().nullable(),
  created_at: z.string(),
  version: z.number(),
})
export type AdminCharge = z.infer<typeof chargeSchema>
export type PaymentMethod = NonNullable<AdminCharge['method']>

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
  cancel_reason: z.string().nullable(),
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
  charges: z.array(chargeSchema),
})
export type AdminEnquiry = z.infer<typeof adminEnquirySchema>

const SELECT =
  'id,status,starts_at,ends_at,ig_handle,people,students,appliances,special_request,quote,price_lines,' +
  'total,payment_deadline,rejection_reason,cancel_reason,submitted_at,version,overlap_count,returning_count,' +
  'package:packages(name,duration_hours),' +
  'enquiry_themes(acknowledged_partial,theme:themes(id,title,theme_photos(storage_path,position))),' +
  'charges(id,kind,label,amount,status,method,paid_at,created_at,version)'

const LIST_LIMIT = 200

/** One tab of the enquiry list. Open work is sorted by date; closed enquiries newest first. */
export async function fetchEnquiries(group: EnquiryGroup): Promise<AdminEnquiry[]> {
  const closed = group === 'closed'
  let query = client().from('enquiries').select(SELECT).in('status', GROUP_STATUSES[group])
  if (group === 'check') query = query.eq('needs_check', true)
  const { data, error } = await query
    .order(closed ? 'submitted_at' : 'starts_at', { ascending: !closed })
    .limit(LIST_LIMIT)
  if (error) throw error
  return z.array(adminEnquirySchema).parse(data).map(sortCharges)
}

/** Booking charge first, then extensions in the order they were added. */
function sortCharges(e: AdminEnquiry): AdminEnquiry {
  const charges = [...e.charges].sort(
    (a, b) =>
      (a.kind === 'booking' ? -1 : 0) - (b.kind === 'booking' ? -1 : 0) ||
      a.created_at.localeCompare(b.created_at),
  )
  return { ...e, charges }
}

/** How many enquiries each open tab holds. */
export async function fetchGroupCounts(): Promise<Record<EnquiryGroup, number>> {
  const open = [
    ...GROUP_STATUSES.review,
    ...GROUP_STATUSES.check,
    ...GROUP_STATUSES.approved,
    ...GROUP_STATUSES.reserved,
  ]
  const { data, error } = await client()
    .from('enquiries')
    .select('status,needs_check')
    .in('status', open)
  if (error) throw error
  const rows = z
    .array(z.object({ status: enquiryStatusSchema, needs_check: z.boolean() }))
    .parse(data)
  const count = (g: EnquiryGroup) => rows.filter((r) => GROUP_STATUSES[g].includes(r.status)).length
  return {
    review: count('review'),
    check: rows.filter((r) => r.needs_check).length,
    approved: count('approved'),
    reserved: count('reserved'),
    closed: 0,
  }
}

export async function fetchEnquiry(id: string): Promise<AdminEnquiry> {
  const { data, error } = await client().from('enquiries').select(SELECT).eq('id', id).single()
  if (error) throw error
  return sortCharges(adminEnquirySchema.parse(data))
}

/** Who else holds the time: another enquiry, or a studio time block (no enquiry, handle or status; a note). */
const collisionPartyFields = {
  enquiry_id: z.string().nullable(),
  ig_handle: z.string().nullable(),
  status: enquiryStatusSchema.nullable(),
  block_note: z.string().nullable(),
  kind: z.enum(['enquired', 'reserved']),
}
const collisionPartySchema = z.object(collisionPartyFields)
export type CollisionParty = z.infer<typeof collisionPartySchema>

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
  receipts: z.array(
    z.object({ charge_id: z.string(), storage_path: z.string(), uploaded_at: z.string() }),
  ),
  history: z.object({ enquiries: z.number(), done: z.number(), no_shows: z.number() }),
  collisions: z.array(
    z.object({
      ...collisionPartyFields,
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

/** Short-lived links to private uploads (reference images, payment receipts), keyed by path. */
export async function signedUrls(paths: string[]): Promise<Map<string, string>> {
  if (paths.length === 0) return new Map()
  const { data, error } = await client()
    .storage.from('uploads')
    .createSignedUrls(paths, SIGNED_URL_SECONDS)
  if (error) throw error
  return new Map(data.flatMap((d) => (d.path && d.signedUrl ? [[d.path, d.signedUrl]] : [])))
}

const TEMPLATE_KEYS = [
  'received',
  'approved',
  'rejected',
  'reserved',
  'cancelled',
  'enquiry_link',
  'reservation_link',
] as const
const templateSchema = z.object({ key: z.enum(TEMPLATE_KEYS), body: z.string() })
export type TemplateKey = (typeof TEMPLATE_KEYS)[number]

export async function fetchTemplates(): Promise<Record<TemplateKey, string>> {
  const { data, error } = await client().from('message_templates').select('key,body')
  if (error) throw error
  const rows = z.array(templateSchema).parse(data)
  return Object.fromEntries(
    TEMPLATE_KEYS.map((key) => [key, rows.find((r) => r.key === key)?.body ?? '']),
  ) as Record<TemplateKey, string>
}

export function useTemplates() {
  return useQuery({ queryKey: ['admin', 'message-templates'], queryFn: fetchTemplates })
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

/** Marks one charge paid. A booking charge reserves the time and closes overlapping pending enquiries (AC-07). */
export async function markChargePaid(
  charge: AdminCharge,
  method: PaymentMethod,
): Promise<{ enquiry_status: EnquiryStatusName; slot_taken_ids: string[] }> {
  const { data, error } = await client().rpc('mark_charge_paid', {
    p_charge_id: charge.id,
    p_version: charge.version,
    p_method: method,
  })
  if (error) throw new Error(enquiryError(error))
  return z
    .object({ enquiry_status: enquiryStatusSchema, slot_taken_ids: z.array(z.string()) })
    .parse(data)
}

export async function cancelEnquiry(enquiry: AdminEnquiry, reason: string): Promise<void> {
  const { error } = await client().rpc('cancel_enquiry', {
    p_enquiry_id: enquiry.id,
    p_version: enquiry.version,
    p_reason: reason,
  })
  if (error) throw new Error(enquiryError(error))
}

const extensionCollisionSchema = z.array(
  z.object({
    ...collisionPartyFields,
    starts_at: z.string(),
    ends_at: z.string(),
  }),
)
export type ExtensionCollision = z.infer<typeof extensionCollisionSchema>[number]

/** Thrown when the added time overlaps other enquiries; the admin may confirm and override (AC-17). */
export class CollisionError extends Error {
  readonly collisions: ExtensionCollision[]
  constructor(collisions: ExtensionCollision[]) {
    super('The extra time overlaps other bookings.')
    this.collisions = collisions
  }
}

export type ExtensionRate = 'adult' | 'student'

/** Adds time to a reserved booking as a new unpaid charge (AC-17). */
export async function extendBooking(
  enquiry: AdminEnquiry,
  minutes: number,
  rate: ExtensionRate,
  override: boolean,
): Promise<void> {
  const { error } = await client().rpc('extend_booking', {
    p_enquiry_id: enquiry.id,
    p_version: enquiry.version,
    p_minutes: minutes,
    p_rate: rate,
    p_override: override,
  })
  if (!error) return
  if (error.message === 'COLLISION') {
    const parsed = extensionCollisionSchema.safeParse(safeJson(error.details))
    if (parsed.success) throw new CollisionError(parsed.data)
  }
  throw new Error(enquiryError(error))
}

function safeJson(text: string | null | undefined): unknown {
  try {
    return text ? JSON.parse(text) : null
  } catch {
    return null
  }
}

/** Expires approved enquiries past their deadline now instead of waiting for the next minute (FMEA). */
export async function expireOverdue(): Promise<number> {
  const { data, error } = await client().rpc('expire_overdue')
  if (error) throw new Error(enquiryError(error))
  return z.number().parse(data)
}

const setupSchema = z.object({ payment_qr: z.boolean(), address: z.boolean() })
export type SetupStatus = z.infer<typeof setupSchema>

/** Whether the payment QR and the studio address are set (EC-04). */
export async function fetchSetupStatus(): Promise<SetupStatus> {
  const { data, error } = await client().rpc('admin_setup_status')
  if (error) throw new Error(enquiryError(error))
  return setupSchema.parse(data)
}

const ENQUIRY_ERRORS: Record<string, string> = {
  INVALID_STATE: 'This enquiry has moved on since you opened it. Reload to see its status.',
  ALREADY_PAID: 'This charge is already marked paid.',
  ONE_DAY: 'A booking cannot run past midnight. Add less time.',
  NO_PRICE: 'This package has no extra-hour price, so time cannot be added here.',
  VALIDATION: 'Add between 30 minutes and 12 hours, in steps of 30 minutes.',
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
