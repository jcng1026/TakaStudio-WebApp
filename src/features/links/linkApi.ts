import { useQuery } from '@tanstack/react-query'
import { z } from 'zod'
import { requireSupabase } from '../../lib/supabase'

// A customer's direct link (spec 2.3 direct_link, AC-11, AC-12): what the studio filled in. The token is the
// only way in; a used or expired link says so (NT-20, NT-21).

const linkSchema = z.object({
  kind: z.enum(['enquiry', 'reservation']),
  package_id: z.string(),
  theme_ids: z.array(z.string()),
  starts_at: z.string(),
  ends_at: z.string(),
  ig_handle: z.string().nullable(),
  special_request: z.string(),
  total: z.number().nullable(),
  bypass_participant_limit: z.boolean(),
  expires_at: z.string(),
})
export type DirectLink = z.infer<typeof linkSchema>

export type LinkLookup = DirectLink | 'not_found' | 'expired'

export async function fetchDirectLink(token: string): Promise<LinkLookup> {
  const { data, error } = await requireSupabase().rpc('direct_link', { p_token: token })
  if (error) {
    if (error.message === 'NOT_FOUND') return 'not_found'
    if (error.message === 'LINK_EXPIRED') return 'expired'
    if (error.message === 'RATE_LIMITED')
      throw new Error('This page was refreshed too often. Wait a minute and try again.')
    throw error
  }
  return linkSchema.parse(data)
}

/** Read once per visit: every read is rate limited, and the first one marks the link as opened. */
export const useDirectLink = (token: string) =>
  useQuery({
    queryKey: ['direct-link', token],
    queryFn: () => fetchDirectLink(token),
    staleTime: Infinity,
    refetchOnWindowFocus: false,
    retry: false,
  })
