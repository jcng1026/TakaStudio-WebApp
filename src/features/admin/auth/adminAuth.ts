import { useQuery, useQueryClient } from '@tanstack/react-query'
import { z } from 'zod'
import { requireSupabase } from '../../../lib/supabase'

// Admin sign-in (spec AC-13): password, then a 6-digit emailed code, unless this browser is a trusted
// device. The database decides whether a session is verified (public.is_admin); this file only drives it.

const DEVICE_KEY = 'takastudio.trustedDevice'

const statusSchema = z.object({
  is_admin_account: z.boolean(),
  role: z.enum(['owner', 'admin']).nullable(),
  display_name: z.string().nullable(),
  verified: z.boolean(),
})
export type AdminStatus = z.infer<typeof statusSchema>

const verifySchema = z.object({
  ok: z.boolean(),
  error: z.enum(['NOT_ADMIN', 'NO_CODE', 'LOCKED', 'CODE_EXPIRED', 'WRONG_CODE']).optional(),
  attempts_left: z.number().optional(),
  device_token: z.string().nullable().optional(),
})

const client = requireSupabase

export const adminKeys = { status: ['admin', 'status'] as const }

/** null when nobody is signed in. */
export async function fetchAdminStatus(): Promise<AdminStatus | null> {
  const { data: session } = await client().auth.getSession()
  if (!session.session) return null
  const { data, error } = await client().rpc('my_admin_status')
  if (error) throw error
  return statusSchema.parse(data)
}

export const useAdminStatus = () =>
  useQuery({ queryKey: adminKeys.status, queryFn: fetchAdminStatus, staleTime: 60_000 })

export function useRefreshAdminStatus() {
  const queryClient = useQueryClient()
  return () => queryClient.invalidateQueries({ queryKey: adminKeys.status })
}

export async function signInWithPassword(email: string, password: string): Promise<string | null> {
  const { error } = await client().auth.signInWithPassword({ email, password })
  return error ? 'That email and password do not match an admin account.' : null
}

/** Verifies this session with the stored trusted-device token, if there is a valid one. */
export async function tryTrustedDevice(): Promise<boolean> {
  const token = localStorage.getItem(DEVICE_KEY)
  if (!token) return false
  const { data, error } = await client().rpc('verify_trusted_device', { p_token: token })
  if (error || data !== true) {
    localStorage.removeItem(DEVICE_KEY)
    return false
  }
  return true
}

/** Asks the login-code function to email a code. Returns an error message, or null when sent. */
export async function requestCode(): Promise<string | null> {
  const { error } = await client().functions.invoke('login-code', { method: 'POST' })
  if (!error) return null
  // The function answers { success: false, error: { message } } with a non-2xx status.
  const context = (error as { context?: Response }).context
  const body = await context?.json?.().catch(() => null)
  return body?.error?.message ?? 'Could not send the code. Try again.'
}

export type VerifyResult = { ok: true } | { ok: false; message: string }

export async function verifyCode(code: string, remember: boolean): Promise<VerifyResult> {
  const { data, error } = await client().rpc('verify_login_code', {
    p_code: code,
    p_remember: remember,
    p_device_label: navigator.userAgent.slice(0, 60),
  })
  if (error) return { ok: false, message: 'Something went wrong. Try again.' }
  const result = verifySchema.parse(data)
  if (result.ok) {
    if (result.device_token) localStorage.setItem(DEVICE_KEY, result.device_token)
    return { ok: true }
  }
  const left = result.attempts_left ?? 0
  const messages: Record<string, string> = {
    WRONG_CODE: `That code is not right. ${left} ${left === 1 ? 'try' : 'tries'} left.`,
    LOCKED: 'Too many wrong codes. Sign-in is locked for 15 minutes.',
    CODE_EXPIRED: 'That code has expired. Send a new one.',
    NO_CODE: 'Send a code first.',
    NOT_ADMIN: 'This account is not an admin.',
  }
  return { ok: false, message: messages[result.error ?? ''] ?? 'Sign-in failed.' }
}

export async function signOut(): Promise<void> {
  await client().auth.signOut()
}
