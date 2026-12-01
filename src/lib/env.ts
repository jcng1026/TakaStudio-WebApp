// Public build-time configuration. Only values that are safe in the browser bundle belong here.
// The publishable key is public by design: access is enforced by row-level security in the database.

export interface PublicEnv {
  supabaseUrl: string
  supabasePublishableKey: string
}

export type PublicEnvResult = { ok: true; env: PublicEnv } | { ok: false; missing: string[] }

type EnvSource = Record<string, string | boolean | undefined>

function readString(source: EnvSource, name: string): string | undefined {
  const value = source[name]
  return typeof value === 'string' && value.trim() !== '' ? value : undefined
}

/**
 * Reads the public configuration without throwing, so a missing value shows up as a clear
 * message on the page instead of a blank site.
 */
export function readPublicEnv(source: EnvSource): PublicEnvResult {
  const supabaseUrl = readString(source, 'VITE_SUPABASE_URL')
  const supabasePublishableKey = readString(source, 'VITE_SUPABASE_PUBLISHABLE_KEY')

  if (!supabaseUrl || !supabasePublishableKey) {
    const missing = [
      supabaseUrl ? null : 'VITE_SUPABASE_URL',
      supabasePublishableKey ? null : 'VITE_SUPABASE_PUBLISHABLE_KEY',
    ].filter((name): name is string => name !== null)
    return { ok: false, missing }
  }
  return { ok: true, env: { supabaseUrl, supabasePublishableKey } }
}
