import { z } from 'zod'
import { requireSupabase } from '../../../lib/supabase'
import { toWebp } from '../../../lib/webp'
import { friendlyError } from '../../../lib/dbErrors'
import { isSafeLink } from '../../../lib/links'

// Home page promotions (spec 2.2): display only. Discounts are applied as approval line items.

const client = requireSupabase

export const promotionStateSchema = z.enum(['showing', 'scheduled', 'ended', 'off'])

export const adminPromotionSchema = z.object({
  id: z.string(),
  title: z.string(),
  body: z.string(),
  fine_print: z.string(),
  when_label: z.string(),
  poster_path: z.string().nullable(),
  button_label: z.string(),
  button_link: z.string(),
  show_from: z.string().nullable(),
  show_until: z.string().nullable(),
  sort_order: z.number(),
  is_enabled: z.boolean(),
  version: z.number(),
  display_state: promotionStateSchema,
})
export type AdminPromotion = z.infer<typeof adminPromotionSchema>

export const promotionFormSchema = z
  .object({
    title: z.string().trim().min(1, 'Add a title').max(80),
    body: z.string().trim().max(600),
    fine_print: z.string().trim().max(300),
    when_label: z.string().trim().max(40),
    button_label: z.string().trim().max(40),
    button_link: z
      .string()
      .trim()
      .refine(isSafeLink, 'Use a page on this site (starting with /) or an https:// link'),
    show_from: z.string().nullable(),
    show_until: z.string().nullable(),
    is_enabled: z.boolean(),
  })
  .refine((v) => !v.show_from || !v.show_until || v.show_from <= v.show_until, {
    message: 'The end date is before the start date',
    path: ['show_until'],
  })
  .refine((v) => Boolean(v.button_label) === Boolean(v.button_link), {
    message: 'Give the button both a text and a link, or neither',
    path: ['button_link'],
  })
export type PromotionForm = z.infer<typeof promotionFormSchema>

const SELECT =
  'id,title,body,fine_print,when_label,poster_path,button_label,button_link,show_from,show_until,' +
  'sort_order,is_enabled,version,display_state'

/** Every promotion, in home page order (a verified admin sees all of them). */
export async function fetchAllPromotions(): Promise<AdminPromotion[]> {
  const { data, error } = await client().from('promotions').select(SELECT).order('sort_order')
  if (error) throw error
  return z.array(adminPromotionSchema).parse(data)
}

export async function fetchPromotion(id: string): Promise<AdminPromotion> {
  const { data, error } = await client().from('promotions').select(SELECT).eq('id', id).single()
  if (error) throw error
  return adminPromotionSchema.parse(data)
}

export async function createPromotion(form: PromotionForm, sortOrder: number): Promise<string> {
  const { data, error } = await client()
    .from('promotions')
    .insert({ ...form, sort_order: sortOrder })
    .select('id')
    .single()
  if (error) throw new Error(friendlyError(error))
  return data.id
}

/** Saves only if nobody saved since `version` was loaded. */
export async function updatePromotion(
  id: string,
  version: number,
  changes: Partial<PromotionForm> & { poster_path?: string | null },
): Promise<void> {
  const { data, error } = await client()
    .from('promotions')
    .update(changes)
    .eq('id', id)
    .eq('version', version)
    .select('id')
  if (error) throw new Error(friendlyError(error))
  if (!data.length)
    throw new Error('Someone else changed this promotion. Reload to see their changes.')
}

export async function reorderPromotions(ids: string[]): Promise<void> {
  const { error } = await client().rpc('reorder_promotions', { p_ids: ids })
  if (error) throw new Error(friendlyError(error))
}

const FILE_WARNING = 'Saved, but the old poster file could not be removed from storage.'

/** Removes a file; returns a warning instead of failing, because the change itself already saved. */
async function removeFile(path: string | null): Promise<string | null> {
  if (!path) return null
  const { error } = await client().storage.from('media').remove([path])
  return error ? FILE_WARNING : null
}

/** Uploads a new poster (converted to WebP in the browser) and replaces the old one.
 *  Returns a warning if the old file could not be removed. */
export async function replacePoster(promotion: AdminPromotion, file: File): Promise<string | null> {
  const image = await toWebp(file)
  const path = `promotions/${crypto.randomUUID()}.webp`
  const { error } = await client()
    .storage.from('media')
    .upload(path, image.blob, { contentType: 'image/webp' })
  if (error) throw new Error('The poster could not be uploaded. Try again.')
  try {
    await updatePromotion(promotion.id, promotion.version, { poster_path: path })
  } catch (e) {
    await removeFile(path) // best effort; the save error is what matters
    throw e
  }
  return removeFile(promotion.poster_path)
}

/** Deletes the promotion; returns a warning if its poster file could not be removed. */
export async function deletePromotion(promotion: AdminPromotion): Promise<string | null> {
  const { error } = await client().from('promotions').delete().eq('id', promotion.id)
  if (error) throw new Error(friendlyError(error))
  return (
    (await removeFile(promotion.poster_path)) &&
    'Deleted, but the poster file could not be removed from storage.'
  )
}
