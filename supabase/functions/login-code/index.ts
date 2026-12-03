// Sends the admin sign-in code (AC-13, step 2 of 2). Called by a signed-in admin right after the password.
// The code is created and stored (hashed) by public.admin_issue_login_code; this function only emails it.
//
// Secrets (supabase secrets set ... in production; config.jsonc edge_runtime.secrets locally):
//   SMTP_HOST, SMTP_PORT, SMTP_SECURE ("true" for port 465), SMTP_USER, SMTP_PASS, SMTP_FROM,
//   ALLOWED_ORIGIN (the site's origin; "*" locally).
import { createClient } from 'npm:@supabase/supabase-js@2'
import nodemailer from 'npm:nodemailer@6'

const env = (name: string, fallback?: string): string => {
  const value = Deno.env.get(name) ?? fallback
  if (value === undefined) throw new Error(`Missing secret ${name}`)
  return value
}

// Required: the site's origin (e.g. https://takastudio-webapp.<account>.workers.dev), or * locally.
const corsHeaders = {
  'Access-Control-Allow-Origin': env('ALLOWED_ORIGIN'),
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

function reply(status: number, body: Record<string, unknown>): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  })
}

const fail = (status: number, code: string, message: string) =>
  reply(status, { success: false, error: { code, message } })

/** The session id inside a verified access token (getUser has already checked the signature). */
function sessionIdOf(jwt: string): string | null {
  try {
    const payload = JSON.parse(atob(jwt.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')))
    return typeof payload.session_id === 'string' ? payload.session_id : null
  } catch {
    return null
  }
}

const ERRORS: Record<string, [number, string]> = {
  NOT_ADMIN: [403, 'This account is not an admin.'],
  NO_SESSION: [401, 'Please sign in again.'],
  LOCKED: [423, 'Too many wrong codes. Try again in 15 minutes.'],
  RATE_LIMITED: [429, 'Too many codes requested. Try again later.'],
}

async function sendCode(to: string, code: string): Promise<void> {
  const host = env('SMTP_HOST')
  const port = Number(env('SMTP_PORT', '465'))
  const user = Deno.env.get('SMTP_USER')
  // Deno's Node DNS layer cannot resolve names here ("queryA UNKNOWN" / ENOTFOUND), but Deno's own
  // resolver can, so resolve first and keep the name for the TLS certificate check.
  const address = /^[\d.]+$/.test(host) ? host : (await Deno.resolveDns(host, 'A'))[0]
  const transport = nodemailer.createTransport({
    host: address,
    port,
    secure: env('SMTP_SECURE', port === 465 ? 'true' : 'false') === 'true',
    tls: { servername: host },
    auth: user ? { user, pass: env('SMTP_PASS') } : undefined,
  })
  await transport.sendMail({
    from: env('SMTP_FROM'),
    to,
    subject: `Your sign-in code: ${code}`,
    text: `Your studio admin sign-in code is ${code}.\n\nIt expires in 10 minutes. If you did not try to sign in, change your password.`,
  })
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (req.method !== 'POST') return fail(405, 'METHOD_NOT_ALLOWED', 'Use POST.')

  const jwt = req.headers.get('Authorization')?.replace(/^Bearer /, '') ?? ''
  const url = env('SUPABASE_URL')
  const serviceKey = Deno.env.get('SUPABASE_SECRET_KEY') ?? env('SUPABASE_SERVICE_ROLE_KEY')
  const admin = createClient(url, serviceKey, { auth: { persistSession: false } })

  const { data: userData, error: userError } = await admin.auth.getUser(jwt)
  const sessionId = sessionIdOf(jwt)
  if (userError || !userData.user || !sessionId)
    return fail(401, 'NO_SESSION', ERRORS.NO_SESSION[1])

  const { data, error } = await admin.rpc('admin_issue_login_code', {
    p_user_id: userData.user.id,
    p_session_id: sessionId,
  })
  if (error) {
    const known = ERRORS[error.message]
    if (known) return fail(known[0], error.message, known[1])
    console.error('admin_issue_login_code failed', error.message)
    return fail(500, 'SERVER_ERROR', 'Could not create a code. Try again.')
  }

  try {
    await sendCode(data.email, data.code)
  } catch (e) {
    console.error('sending the code failed', e instanceof Error ? e.message : e)
    return fail(502, 'EMAIL_FAILED', 'Could not send the code. Try again.')
  }
  return reply(200, { success: true, data: { sent: true } })
})
