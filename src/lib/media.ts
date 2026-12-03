import { publicEnv } from './supabase'

/** Public URL of a file in the `media` bucket, or null when the app has no Supabase configuration. */
export function mediaUrl(path: string | null | undefined): string | null {
  if (!path || !publicEnv.ok) return null
  return `${publicEnv.env.supabaseUrl}/storage/v1/object/public/media/${path}`
}

export const LOGO_PATH = 'brand/logo-white.png'
