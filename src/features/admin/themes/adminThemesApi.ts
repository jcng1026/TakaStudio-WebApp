import { z } from 'zod'
import { requireSupabase } from '../../../lib/supabase'
import { toWebp } from '../../../lib/webp'
import { themeStatusSchema } from '../../catalog/api'

// Admin reads and writes for themes. Row-level security only lets a verified admin session through,
// and every change is recorded by the audit triggers.

const photoSchema = z.object({
  id: z.string(),
  storage_path: z.string(),
  position: z.number(),
  focal_point: z.string(),
  alt: z.string(),
})
const overrideSchema = z.object({
  package_id: z.string(),
  adult_price: z.number(),
  student_price: z.number(),
  adult_extra_hour: z.number().nullable(),
  student_extra_hour: z.number().nullable(),
})
export const editableThemeSchema = z.object({
  id: z.string(),
  slug: z.string(),
  set_no: z.number(),
  title: z.string(),
  description: z.string(),
  props: z.array(z.string()),
  tags: z.array(z.string()),
  available_from: z.string().nullable(),
  available_to: z.string().nullable(),
  setup_buffer_minutes: z.number(),
  teardown_buffer_minutes: z.number(),
  is_disabled: z.boolean(),
  deleted_at: z.string().nullable(),
  version: z.number(),
  status: themeStatusSchema,
  theme_photos: z.array(photoSchema),
  theme_price_overrides: z.array(overrideSchema),
})
export type EditableTheme = z.infer<typeof editableThemeSchema>
export type EditablePhoto = z.infer<typeof photoSchema>
export type Override = z.infer<typeof overrideSchema>

/** Fields the editor form saves. */
export const themeFormSchema = z
  .object({
    title: z.string().trim().min(1, 'Add a title').max(80),
    slug: z
      .string()
      .trim()
      .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, 'Lowercase letters, numbers and single dashes')
      .max(60),
    set_no: z.number().int().min(1).max(99),
    description: z.string().trim().max(2000),
    props: z.array(z.string().trim().min(1).max(80)).max(30),
    tags: z.array(z.string().trim().min(1).max(40)).max(10),
    available_from: z.string().nullable(),
    available_to: z.string().nullable(),
    setup_buffer_minutes: z.number().int().min(0).max(120),
    teardown_buffer_minutes: z.number().int().min(0).max(120),
  })
  .refine((v) => !v.available_from || !v.available_to || v.available_from <= v.available_to, {
    message: 'The end date is before the start date',
    path: ['available_to'],
  })
export type ThemeForm = z.infer<typeof themeFormSchema>

const SELECT =
  'id,slug,set_no,title,description,props,tags,available_from,available_to,setup_buffer_minutes,' +
  'teardown_buffer_minutes,is_disabled,deleted_at,version,status,' +
  'theme_photos(id,storage_path,position,focal_point,alt),' +
  'theme_price_overrides(package_id,adult_price,student_price,adult_extra_hour,student_extra_hour)'

const client = requireSupabase

const MESSAGES: Record<string, string> = {
  OWNER_ONLY: 'Only the Owner can do that.',
  HAS_BOOKINGS: 'This theme has bookings, so it cannot be deleted.',
  STALE_VERSION: 'Someone else changed this theme. Reload to see their changes.',
  PHOTOS_CHANGED: 'The photos changed. Reload and try again.',
  NOT_FOUND: 'This theme no longer exists.',
}

/** Turns database errors into messages an admin can act on, without showing database internals. */
export function friendlyError(error: { code?: string; message?: string }): string {
  if (error.message && MESSAGES[error.message]) return MESSAGES[error.message]
  if (error.code === '23505') return 'Another theme already uses that link name or set number.'
  if (error.code === '23514') return 'One of the values is outside what is allowed.'
  if (error.code === '42501') return 'You do not have permission to do that. Try signing in again.'
  return 'Something went wrong. Try again.'
}

async function removeFiles(paths: string[]): Promise<void> {
  if (!paths.length) return
  const { error } = await client().storage.from('media').remove(paths)
  if (error) throw new Error('Saved, but some photo files could not be removed from storage.')
}

export async function fetchEditableTheme(id: string): Promise<EditableTheme> {
  const { data, error } = await client().from('themes').select(SELECT).eq('id', id).single()
  if (error) throw error
  const theme = editableThemeSchema.parse(data)
  return { ...theme, theme_photos: [...theme.theme_photos].sort((a, b) => a.position - b.position) }
}

export async function nextSetNumber(): Promise<number> {
  const { data, error } = await client()
    .from('themes')
    .select('set_no')
    .order('set_no', { ascending: false })
    .limit(1)
  if (error) throw error
  return (data?.[0]?.set_no ?? 0) + 1
}

export async function createTheme(form: ThemeForm): Promise<string> {
  const { data, error } = await client().from('themes').insert(form).select('id').single()
  if (error) throw new Error(friendlyError(error))
  return data.id
}

/** Saves details and own prices together, only if nobody saved since `version` (spec 2.3). */
export async function saveTheme(
  id: string,
  version: number,
  form: ThemeForm,
  prices: Override[],
): Promise<void> {
  const { error } = await client().rpc('save_theme', {
    p_theme_id: id,
    p_version: version,
    p_theme: form,
    p_prices: prices,
  })
  if (error) throw new Error(friendlyError(error))
}

/** Disable/enable or bin/restore, only if nobody saved since `version`. */
export async function setLifecycle(
  id: string,
  version: number,
  changes: { is_disabled?: boolean; deleted_at?: string | null },
): Promise<void> {
  const { data, error } = await client()
    .from('themes')
    .update(changes)
    .eq('id', id)
    .eq('version', version)
    .select('id')
  if (error) throw new Error(friendlyError(error))
  if (!data.length) throw new Error(MESSAGES.STALE_VERSION)
}

export async function uploadPhoto(themeId: string, file: File, position: number): Promise<void> {
  const image = await toWebp(file)
  const path = `themes/${themeId}/${crypto.randomUUID()}.webp`
  const db = client()
  const { error: upError } = await db.storage
    .from('media')
    .upload(path, image.blob, { contentType: 'image/webp' })
  if (upError) throw new Error(upError.message)
  const { error } = await db.from('theme_photos').insert({
    theme_id: themeId,
    storage_path: path,
    position,
    width: image.width,
    height: image.height,
    alt: file.name.replace(/\.[^.]+$/, '').slice(0, 200),
  })
  if (error) {
    await removeFiles([path]).catch(() => undefined) // best effort; the row error is what matters
    throw new Error(friendlyError(error))
  }
}

/** Saves a new photo order in one transaction (the first is the cover). */
export async function reorderPhotos(themeId: string, photos: EditablePhoto[]): Promise<void> {
  const { error } = await client().rpc('reorder_theme_photos', {
    p_theme_id: themeId,
    p_photo_ids: photos.map((p) => p.id),
  })
  if (error) throw new Error(friendlyError(error))
}

/** Removes a photo and closes the gap in one transaction, then deletes its file. */
export async function removePhoto(photo: EditablePhoto): Promise<void> {
  const { data, error } = await client().rpc('remove_theme_photo', { p_photo_id: photo.id })
  if (error) throw new Error(friendlyError(error))
  await removeFiles([z.string().parse(data)])
}

/** Owner only (AC-14): deletes the theme and its photo files. */
export async function deleteThemeForever(themeId: string): Promise<void> {
  const db = client()
  const { data, error } = await db.rpc('delete_theme', { p_theme_id: themeId })
  if (error) throw new Error(friendlyError(error))
  await removeFiles(z.array(z.string()).parse(data))
}
