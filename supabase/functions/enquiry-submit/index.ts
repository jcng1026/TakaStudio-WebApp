// Receives a customer's enquiry (AC-03, AC-24): checks the Turnstile captcha, checks and stores up to 3
// reference images in the private uploads bucket, then hands everything to public.submit_enquiry, which
// validates the form, checks collisions and rate limits, and creates the enquiry in one transaction.
//
// Request: multipart/form-data with `payload` (the enquiry as JSON, spec 2.3 enquiry-submit, with `link_token`
// when it comes from a direct enquiry or reservation link), `turnstile_token` and up to 3 `images` (WebP, made
// in the browser, up to 2 MB each).
// Secrets: TURNSTILE_SECRET_KEY, ALLOWED_ORIGIN (local values in config.jsonc edge_runtime.secrets).
import { createClient } from 'npm:@supabase/supabase-js@2'
import { env, fail, reply, corsHeaders, serviceKey } from '../_shared/http.ts'
import { isWebp, MAX_IMAGE_BYTES } from '../_shared/images.ts'

const MAX_IMAGES = 3

// Database error codes from submit_enquiry -> HTTP status and the message the customer sees.
const ERRORS: Record<string, [number, string]> = {
  VALIDATION: [400, 'Please check the highlighted fields.'],
  SLOT_RESERVED: [409, 'That time has just been reserved. Please choose another time or theme.'],
  ACK_REQUIRED: [
    409,
    'Part of that time is reserved on a theme you chose. Please confirm or pick another theme.',
  ],
  THEME_NOT_BOOKABLE: [422, 'One of your themes is not open on that date.'],
  NOT_FOUND: [404, 'One of your themes is no longer available. Please choose another.'],
  TERMS_CHANGED: [
    409,
    'The booking terms were just updated. Please reload the page and accept them again.',
  ],
  RATE_LIMITED: [429, 'Too many enquiries. Please try again later or message us on Instagram.'],
  SLOT_HELD: [
    409,
    'Someone else is paying for this time right now. Please message us on Instagram.',
  ],
  LINK_NOT_FOUND: [404, 'This link was not found. Please ask us for a new one.'],
  LINK_EXPIRED: [
    410,
    'This link has already been used or has expired. Please ask us for a new one.',
  ],
}

async function captchaPasses(token: string, ip: string | null): Promise<boolean> {
  const body = new FormData()
  body.append('secret', env('TURNSTILE_SECRET_KEY'))
  body.append('response', token)
  if (ip) body.append('remoteip', ip)
  const res = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
    method: 'POST',
    body,
  })
  if (!res.ok) throw new Error(`Turnstile answered ${res.status}`)
  const result = await res.json()
  return result.success === true
}

function clientIp(req: Request): string | null {
  return (
    req.headers.get('cf-connecting-ip') ??
    req.headers.get('x-forwarded-for')?.split(',')[0].trim() ??
    null
  )
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (req.method !== 'POST') return fail(405, 'METHOD_NOT_ALLOWED', 'Use POST.')

  let form: FormData
  let payload: unknown
  try {
    form = await req.formData()
    payload = JSON.parse(String(form.get('payload') ?? ''))
  } catch {
    return fail(400, 'VALIDATION', 'The form could not be read. Reload the page and try again.')
  }

  const ip = clientIp(req)
  const token = String(form.get('turnstile_token') ?? '')
  try {
    if (!token || !(await captchaPasses(token, ip)))
      return fail(403, 'CAPTCHA', 'Please complete the "verify you are human" check again.')
  } catch (e) {
    console.error('captcha check failed', e instanceof Error ? e.message : e)
    return fail(
      503,
      'CAPTCHA_UNAVAILABLE',
      'We could not check the captcha. Try again in a minute.',
    )
  }

  const files = form.getAll('images').filter((f): f is File => f instanceof File)
  if (files.length > MAX_IMAGES)
    return fail(400, 'VALIDATION', 'Up to 3 reference images.', {
      images: 'Up to 3 reference images.',
    })
  const images: Uint8Array[] = []
  for (const file of files) {
    if (file.size > MAX_IMAGE_BYTES)
      return fail(413, 'FILE_TOO_LARGE', 'Each reference image can be up to 2 MB.', {
        images: 'Each image can be up to 2 MB.',
      })
    const bytes = new Uint8Array(await file.arrayBuffer())
    if (!isWebp(bytes))
      return fail(400, 'FILE_TYPE', 'Reference images must be photos.', {
        images: 'Use JPG, PNG or WebP photos.',
      })
    images.push(bytes)
  }

  const db = createClient(env('SUPABASE_URL'), serviceKey(), { auth: { persistSession: false } })
  const uploads = db.storage.from('uploads')
  const paths: string[] = []
  const removeUploads = async () => {
    if (paths.length) await uploads.remove(paths)
  }

  for (const bytes of images) {
    const path = `references/${crypto.randomUUID()}.webp`
    const { error } = await uploads.upload(path, bytes, { contentType: 'image/webp' })
    if (error) {
      console.error('reference image upload failed', error.message)
      await removeUploads()
      return fail(500, 'SERVER_ERROR', 'Could not save your images. Try again.')
    }
    paths.push(path)
  }

  const { data, error } = await db.rpc('submit_enquiry', {
    p: payload,
    p_ip: ip,
    p_images: paths,
  })
  if (error) {
    await removeUploads()
    const known = ERRORS[error.message]
    if (!known) {
      console.error('submit_enquiry failed', error.message)
      return fail(500, 'SERVER_ERROR', 'Something went wrong. Try again.')
    }
    let fields: Record<string, string> | undefined
    if (error.message === 'VALIDATION' && error.details) {
      try {
        fields = JSON.parse(error.details)
      } catch {
        console.error('submit_enquiry validation details are not JSON', error.details)
      }
    }
    if (error.message === 'ACK_REQUIRED' && error.details)
      fields = { themes: known[1], theme_ids: error.details }
    return fail(known[0], error.message, known[1], fields)
  }

  // A repeated idempotency key returns the first enquiry; the images sent again are not needed.
  if (data.repeated) await removeUploads()
  return reply(201, {
    success: true,
    data: {
      enquiry_id: data.enquiry_id,
      status: data.status,
      token: data.token,
      overlapping_count: data.overlapping_count,
    },
  })
})
