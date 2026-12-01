import { createClient } from '@supabase/supabase-js'
import { readPublicEnv } from './env'

export const publicEnv = readPublicEnv(import.meta.env)

/** null when the build is missing its Supabase configuration (see publicEnv.missing). */
export const supabase = publicEnv.ok
  ? createClient(publicEnv.env.supabaseUrl, publicEnv.env.supabasePublishableKey)
  : null
