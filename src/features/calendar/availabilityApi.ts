import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { z } from 'zod'
import { requireSupabase } from '../../lib/supabase'
import { fetchSettings } from '../enquiry/enquiryApi'
import { monthKey, monthRange, type Month, type Taken } from './month'

// Taken time for the calendar, the home page search and the availability image (spec 2.3 get_availability).
// Only theme, start, end and kind come back: never names, handles or enquiry ids (AC-02, TC-U-09).

const rowSchema = z.object({
  theme_id: z.string(),
  starts_at: z.string(),
  ends_at: z.string(),
  kind: z.enum(['enquired', 'reserved']),
})

/** Taken time on the given themes (null: every listed theme) between two instants. */
export async function fetchAvailability(
  themeIds: string[] | null,
  from: string,
  to: string,
): Promise<Taken[]> {
  const { data, error } = await requireSupabase().rpc('get_availability', {
    p_theme_ids: themeIds,
    p_from: from,
    p_to: to,
  })
  if (error) throw error
  return z
    .array(rowSchema)
    .parse(data)
    .map((r) => ({ themeId: r.theme_id, start: r.starts_at, end: r.ends_at, kind: r.kind }))
}

// Spec 2.3: availability is cached for 30 seconds and checked again when the enquiry is sent.
export const AVAILABILITY_STALE_MS = 30_000

export const useMonthAvailability = (themeIds: string[] | null, month: Month) =>
  useQuery({
    queryKey: ['availability', themeIds, monthKey(month)],
    queryFn: () => {
      const { from, to } = monthRange(month)
      return fetchAvailability(themeIds, from, to)
    },
    staleTime: AVAILABILITY_STALE_MS,
    placeholderData: keepPreviousData,
  })

/** Opening hours (and the other public studio settings). */
export const useStudioSettings = () =>
  useQuery({ queryKey: ['studio-settings'], queryFn: fetchSettings, staleTime: 10 * 60 * 1000 })
