import { z } from 'zod'
import { FunctionsHttpError } from '@supabase/supabase-js'
import { requireSupabase } from '../../lib/supabase'

// Customer side of enquiries (spec 2.3). Reads go to database functions (check_enquiry, quote_enquiry,
// enquiry_status); the enquiry itself is sent to the enquiry-submit Edge Function, which checks the captcha.

const client = requireSupabase

export const settingsSchema = z.object({
  opens_at: z.string(),
  closes_at: z.string(),
  payment_deadline_hours: z.number(),
})
export type StudioSettings = z.infer<typeof settingsSchema>

export async function fetchSettings(): Promise<StudioSettings> {
  const { data, error } = await client()
    .from('studio_settings')
    .select('opens_at,closes_at,payment_deadline_hours')
    .single()
  if (error) throw error
  return settingsSchema.parse(data)
}

export const termsSchema = z.object({
  id: z.string(),
  kind: z.enum(['terms', 'privacy']),
  version: z.number(),
  body: z.string(),
})
export type Terms = z.infer<typeof termsSchema>

/** The current booking terms and privacy notice. */
export async function fetchCurrentTerms(): Promise<{ terms: Terms; privacy: Terms }> {
  const { data, error } = await client()
    .from('terms_versions')
    .select('id,kind,version,body')
    .order('version', { ascending: false })
  if (error) throw error
  const all = z.array(termsSchema).parse(data)
  const terms = all.find((t) => t.kind === 'terms')
  const privacy = all.find((t) => t.kind === 'privacy')
  if (!terms || !privacy) throw new Error('The booking terms are missing.')
  return { terms, privacy }
}

const rangeSchema = z.object({ start: z.string(), end: z.string() })

export const themeStateSchema = z.enum(['free', 'enquired', 'partial', 'reserved', 'closed'])
export type ThemeState = z.infer<typeof themeStateSchema>

const checkSchema = z.object({
  time_error: z.string().nullable(),
  overlapping_count: z.number(),
  themes: z.array(
    z.object({
      theme_id: z.string(),
      state: themeStateSchema,
      enquiry_count: z.number(),
      free_ranges: z.array(rangeSchema),
    }),
  ),
})
export type EnquiryCheck = z.infer<typeof checkSchema>
export type ThemeCheck = EnquiryCheck['themes'][number]

export interface TimeChoice {
  packageId: string
  start: string // ISO instant
  end: string
}

/** Collision states for the candidate themes, and the overlap count for the selected ones (AC-04, AC-05). */
export async function checkEnquiry(
  time: TimeChoice,
  candidateIds: string[],
  selectedIds: string[],
): Promise<EnquiryCheck> {
  const { data, error } = await client().rpc('check_enquiry', {
    p_package_id: time.packageId,
    p_theme_ids: candidateIds,
    p_start: time.start,
    p_end: time.end,
    p_selected: selectedIds,
  })
  if (error) throw error
  return checkSchema.parse(data)
}

export const priceLineSchema = z.object({ label: z.string(), amount: z.number() })
export type PriceLine = z.infer<typeof priceLineSchema>

const quoteSchema = z.object({ lines: z.array(priceLineSchema), total: z.number() })
export type Quote = z.infer<typeof quoteSchema>

/** The estimated price, worked out by the database (public.quote_enquiry). Without a time it prices the
 * package's own length. */
export async function quoteEnquiry(
  packageId: string,
  time: TimeChoice | null,
  themeIds: string[],
  people: number,
  students: number,
): Promise<Quote> {
  const { data, error } = await client().rpc('quote_enquiry', {
    p_package_id: packageId,
    p_theme_ids: themeIds,
    p_people: people,
    p_students: students,
    p_start: time?.start ?? null,
    p_end: time?.end ?? null,
  })
  if (error) throw error
  return quoteSchema.parse(data)
}

export interface EnquiryPayload {
  link_token?: string
  idempotency_key: string
  package_id: string
  theme_ids: string[]
  acknowledged_theme_ids: string[]
  start: string
  end: string
  customer: { ig_handle: string; name: string; phone: string }
  participants: { nickname: string; role: string; is_student: boolean }[]
  appliances: string
  nsfw: { enabled: boolean; level?: string }
  special_request: string
  terms_version_id: string | null
  privacy_version_id: string | null
}

const submittedSchema = z.object({
  enquiry_id: z.string(),
  status: z.string(),
  token: z.string(),
  overlapping_count: z.number(),
})
export type Submitted = z.infer<typeof submittedSchema>

/** A refused submission: the code from the Edge Function and a message per field when there are some. */
export class SubmitError extends Error {
  readonly code: string
  readonly fields: Record<string, string>

  constructor(message: string, code: string, fields: Record<string, string> = {}) {
    super(message)
    this.code = code
    this.fields = fields
  }
}

const failureSchema = z.object({
  error: z.object({
    code: z.string(),
    message: z.string(),
    fields: z.record(z.string(), z.string()).optional(),
  }),
})

export async function submitEnquiry(
  payload: EnquiryPayload,
  turnstileToken: string,
  images: Blob[],
): Promise<Submitted> {
  const body = new FormData()
  body.append('payload', JSON.stringify(payload))
  body.append('turnstile_token', turnstileToken)
  images.forEach((image, i) => body.append('images', image, `reference-${i + 1}.webp`))

  const { data, error } = await client().functions.invoke('enquiry-submit', { body })
  if (error)
    throw await submitError(
      error,
      'We could not send your enquiry. Check your connection and try again.',
    )
  return submittedSchema.parse(data.data)
}

/** The Edge Function's own error (code, message, fields), or a network error with the fallback message. */
async function submitError(error: unknown, fallback: string): Promise<SubmitError> {
  if (error instanceof FunctionsHttpError) {
    const parsed = failureSchema.safeParse(await error.context.json().catch(() => null))
    if (parsed.success) {
      const e = parsed.data.error
      return new SubmitError(e.message, e.code, e.fields)
    }
  }
  return new SubmitError(fallback, 'NETWORK')
}

/** Sends a receipt for one charge (spec 2.3 payment-proof). The image is WebP, made in the browser. */
export async function uploadReceipt(token: string, chargeId: string, image: Blob): Promise<void> {
  const body = new FormData()
  body.append('token', token)
  body.append('charge_id', chargeId)
  body.append('image', image, 'receipt.webp')
  const { error } = await client().functions.invoke('payment-proof', { body })
  if (error)
    throw await submitError(
      error,
      'We could not send your receipt. Check your connection and try again.',
    )
}

export const enquiryStatusSchema = z.enum([
  'pending',
  'approved',
  'payment_submitted',
  'reserved',
  'awaiting_closeout',
  'done',
  'no_show',
  'rejected',
  'slot_taken',
  'expired',
  'cancelled',
])
export type EnquiryStatusName = z.infer<typeof enquiryStatusSchema>

const statusSchema = z.object({
  status: enquiryStatusSchema,
  ig_handle: z.string(),
  package: z.object({ id: z.string(), name: z.string() }),
  themes: z.array(
    z.object({ title: z.string(), slug: z.string(), cover_path: z.string().nullable() }),
  ),
  starts_at: z.string(),
  ends_at: z.string(),
  people: z.object({
    models: z.number(),
    photographers: z.number(),
    helpers: z.number(),
    students: z.number(),
  }),
  appliances: z.string(),
  special_request: z.string(),
  reference_image_count: z.number(),
  price: z.object({ lines: z.array(priceLineSchema), total: z.number(), final: z.boolean() }),
  charges: z.array(
    z.object({
      id: z.string(),
      kind: z.enum(['booking', 'extension']),
      label: z.string(),
      amount: z.number(),
      status: z.enum(['unpaid', 'proof_uploaded', 'paid']),
    }),
  ),
  /** Present while something is unpaid; qr_path is null until the studio has set its QR (EC-04). */
  payment: z.object({ qr_path: z.string().nullable() }).nullable(),
  /** Present only while the booking is reserved and until 24 hours after it ends (AC-08). */
  address: z
    .object({
      text: z.string().nullable(),
      instructions: z.string(),
      maps_url: z.string().nullable(),
    })
    .optional(),
  payment_deadline: z.string().nullable(),
  rejection_reason: z.string().nullable(),
  cancel_reason: z.string().nullable(),
  notices: z.array(z.object({ kind: z.literal('overlap'), count: z.number() })),
  submitted_at: z.string(),
})
export type EnquiryStatus = z.infer<typeof statusSchema>
export type StatusCharge = EnquiryStatus['charges'][number]

/** The customer's own enquiry, or null for an unknown link. */
export async function fetchStatus(token: string): Promise<EnquiryStatus | null> {
  const { data, error } = await client().rpc('enquiry_status', { p_token: token })
  if (error) {
    if (error.message === 'NOT_FOUND') return null
    if (error.message === 'RATE_LIMITED')
      throw new Error('This page was refreshed too often. Wait a minute and try again.')
    throw error
  }
  return statusSchema.parse(data)
}
