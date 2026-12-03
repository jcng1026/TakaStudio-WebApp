// Shared by the Edge Functions: secrets, CORS and the response envelope (spec 2.3):
// { success, data } or { success: false, error: { code, message, fields? } }.

export function env(name: string, fallback?: string): string {
  const value = Deno.env.get(name) ?? fallback
  if (value === undefined) throw new Error(`Missing secret ${name}`)
  return value
}

// ALLOWED_ORIGIN is required: the site's origin (e.g. https://takastudio-webapp.<account>.workers.dev), or * locally.
export const corsHeaders = {
  'Access-Control-Allow-Origin': env('ALLOWED_ORIGIN'),
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

export function reply(status: number, body: Record<string, unknown>): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  })
}

export const fail = (
  status: number,
  code: string,
  message: string,
  fields?: Record<string, string>,
) => reply(status, { success: false, error: { code, message, ...(fields ? { fields } : {}) } })

export function serviceKey(): string {
  return Deno.env.get('SUPABASE_SECRET_KEY') ?? env('SUPABASE_SERVICE_ROLE_KEY')
}
