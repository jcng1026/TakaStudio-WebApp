// Receives a payment receipt from a customer's status page (AC-07, NT-18, NT-19): checks the image, stores it in
// the private uploads bucket, then hands it to public.submit_payment_proof, which checks the status link and the
// charge, applies the per-link daily limit and moves an Approved enquiry to Payment submitted.
//
// Request: multipart/form-data with `token` (the status link token), `charge_id` and `image` (WebP, made in the
// browser, up to 2 MB). The status link token is the only key; no sign-in and no captcha.
// Secrets: ALLOWED_ORIGIN (local value in config.jsonc edge_runtime.secrets).
import { createClient } from 'npm:@supabase/supabase-js@2'
import { env, fail, reply, corsHeaders, serviceKey } from '../_shared/http.ts'
import { isWebp, MAX_IMAGE_BYTES } from '../_shared/images.ts'

const TOKEN_RE = /^[A-Za-z0-9_-]{32}$/
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/
const NOT_FOUND_MESSAGE = 'This payment was not found. Reload the page and try again.'

// Database error codes from submit_payment_proof -> HTTP status and the message the customer sees.
const ERRORS: Record<string, [number, string]> = {
  NOT_FOUND: [404, NOT_FOUND_MESSAGE],
  CHARGE_NOT_UNPAID: [
    409,
    'This payment is no longer waiting for a receipt. Reload the page to see why.',
  ],
  RATE_LIMITED: [429, 'Too many receipts today. Please message us on Instagram.'],
  VALIDATION: [400, 'The receipt could not be read. Reload the page and try again.'],
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (req.method !== 'POST') return fail(405, 'METHOD_NOT_ALLOWED', 'Use POST.')

  let form: FormData
  try {
    form = await req.formData()
  } catch {
    return fail(400, 'VALIDATION', 'The receipt could not be read. Reload the page and try again.')
  }
  const token = String(form.get('token') ?? '')
  const chargeId = String(form.get('charge_id') ?? '')
  const image = form.get('image')
  if (!TOKEN_RE.test(token) || !UUID_RE.test(chargeId))
    return fail(404, 'NOT_FOUND', NOT_FOUND_MESSAGE)
  if (!(image instanceof File))
    return fail(400, 'VALIDATION', 'Choose a photo or screenshot of your receipt.')
  if (image.size > MAX_IMAGE_BYTES)
    return fail(413, 'FILE_TOO_LARGE', 'The receipt can be up to 2 MB.')
  const bytes = new Uint8Array(await image.arrayBuffer())
  if (!isWebp(bytes))
    return fail(400, 'FILE_TYPE', 'The receipt must be a photo or screenshot (JPG, PNG or WebP).')

  const db = createClient(env('SUPABASE_URL'), serviceKey(), { auth: { persistSession: false } })

  // Check the link and the charge before storing anything, so guessed links cost no upload. The same
  // checks run again under a lock in submit_payment_proof.
  const { data: status, error: statusError } = await db.rpc('enquiry_status', { p_token: token })
  if (statusError) {
    const known = ERRORS[statusError.message]
    if (!known) console.error('enquiry_status failed', statusError.message)
    return known
      ? fail(known[0], statusError.message, known[1])
      : fail(500, 'SERVER_ERROR', 'Something went wrong. Try again.')
  }
  const charge = (status?.charges as { id: string; status: string }[] | undefined)?.find(
    (c) => c.id === chargeId,
  )
  if (!charge) return fail(404, 'NOT_FOUND', NOT_FOUND_MESSAGE)
  if (charge.status === 'paid' || !status.payment) {
    const [code, message] = ERRORS.CHARGE_NOT_UNPAID
    return fail(code, 'CHARGE_NOT_UNPAID', message)
  }

  const uploads = db.storage.from('uploads')
  const path = `receipts/${crypto.randomUUID()}.webp`
  const { error: uploadError } = await uploads.upload(path, bytes, { contentType: 'image/webp' })
  if (uploadError) {
    console.error('receipt upload failed', uploadError.message)
    return fail(500, 'SERVER_ERROR', 'Could not save your receipt. Try again.')
  }

  const { data, error } = await db.rpc('submit_payment_proof', {
    p_token: token,
    p_charge_id: chargeId,
    p_path: path,
  })
  if (error) {
    await uploads.remove([path])
    const known = ERRORS[error.message]
    if (!known) {
      console.error('submit_payment_proof failed', error.message)
      return fail(500, 'SERVER_ERROR', 'Something went wrong. Try again.')
    }
    return fail(known[0], error.message, known[1])
  }

  // A replaced receipt's file is no longer needed.
  if (data.old_path) {
    const { error: removeError } = await uploads.remove([data.old_path])
    if (removeError) console.error('old receipt not removed', removeError.message)
  }
  return reply(200, {
    success: true,
    data: { charge_status: data.charge_status, enquiry_status: data.enquiry_status },
  })
})
