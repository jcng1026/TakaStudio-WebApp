import { z } from 'zod'
import { DATE_RE } from '../../lib/dates'
import { supabase } from '../../lib/supabase'

const dateString = z.string().regex(DATE_RE)

export const themeStatusSchema = z.enum([
  'active',
  'limited',
  'upcoming',
  'expired',
  'disabled',
  'deleted',
])
export type ThemeStatus = z.infer<typeof themeStatusSchema>

/** Statuses the public site lists. Admins can read more, so public queries filter explicitly. */
export const PUBLIC_STATUSES: ThemeStatus[] = ['active', 'limited', 'upcoming', 'expired']

const photoSchema = z.object({
  id: z.string(),
  storage_path: z.string(),
  position: z.number(),
  focal_point: z.string(),
  alt: z.string(),
  width: z.number().nullable(),
  height: z.number().nullable(),
})

/** One package's price for a theme, worked out by the database function public.prices(). */
export const packagePriceSchema = z.object({
  package_id: z.string(),
  name: z.string(),
  included_people: z.number(),
  theme_count: z.number().nullable(),
  duration_hours: z.number().nullable(),
  adult: z.number(),
  student: z.number(),
  adult_extra_hour: z.number().nullable(),
  student_extra_hour: z.number().nullable(),
  extra_person_price: z.number(),
  is_override: z.boolean(),
})
export type PackagePrice = z.infer<typeof packagePriceSchema>

export const themeSchema = z.object({
  id: z.string(),
  slug: z.string(),
  set_no: z.number(),
  title: z.string(),
  description: z.string(),
  props: z.array(z.string()),
  tags: z.array(z.string()),
  available_from: dateString.nullable(),
  available_to: dateString.nullable(),
  status: themeStatusSchema,
  days_left: z.number().nullable(),
  run_length_days: z.number().nullable(),
  prices: z.array(packagePriceSchema),
  theme_photos: z.array(photoSchema),
})
export type Theme = z.infer<typeof themeSchema>
export type ThemePhoto = z.infer<typeof photoSchema>

export const packageSchema = z.object({
  id: z.string(),
  name: z.string(),
  included_people: z.number(),
  theme_count: z.number().nullable(),
  duration_hours: z.number().nullable(),
  adult_price: z.number(),
  student_price: z.number(),
  adult_extra_hour: z.number().nullable(),
  student_extra_hour: z.number().nullable(),
  extra_person_price: z.number(),
  sort_order: z.number(),
})
export type Package = z.infer<typeof packageSchema>

/** Site paths (not //host) or https links; the database checks the same rule. */
export const isSafeLink = (link: string): boolean =>
  link === '' || /^\/(?!\/)/.test(link) || /^https:\/\/\S+$/.test(link)

export const promotionSchema = z.object({
  id: z.string(),
  title: z.string(),
  body: z.string(),
  fine_print: z.string(),
  when_label: z.string(),
  poster_path: z.string().nullable(),
  button_label: z.string(),
  button_link: z.string().refine(isSafeLink, 'Unsafe link'),
  sort_order: z.number(),
})
export type Promotion = z.infer<typeof promotionSchema>

export const THEME_SELECT =
  'id,slug,set_no,title,description,props,tags,available_from,available_to,' +
  'status,days_left,run_length_days,prices,' +
  'theme_photos(id,storage_path,position,focal_point,alt,width,height)'

function client() {
  if (!supabase) throw new Error('The app is not configured (missing Supabase settings).')
  return supabase
}

function sortPhotos(theme: Theme): Theme {
  return { ...theme, theme_photos: [...theme.theme_photos].sort((a, b) => a.position - b.position) }
}

/** Publicly listed themes, by set number. */
export async function fetchThemes(): Promise<Theme[]> {
  const { data, error } = await client()
    .from('themes')
    .select(THEME_SELECT)
    .in('status', PUBLIC_STATUSES)
    .order('set_no')
  if (error) throw error
  return z.array(themeSchema).parse(data).map(sortPhotos)
}

export async function fetchThemeBySlug(slug: string): Promise<Theme | null> {
  const { data, error } = await client()
    .from('themes')
    .select(THEME_SELECT)
    .eq('slug', slug)
    .in('status', PUBLIC_STATUSES)
    .maybeSingle()
  if (error) throw error
  return data ? sortPhotos(themeSchema.parse(data)) : null
}

export async function fetchPackages(): Promise<Package[]> {
  const { data, error } = await client().from('packages').select('*').order('sort_order')
  if (error) throw error
  return z.array(packageSchema).parse(data)
}

/** Running promotions (public.is_running: switched on and inside their dates). */
export async function fetchPromotions(): Promise<Promotion[]> {
  const { data, error } = await client()
    .from('promotions')
    .select('id,title,body,fine_print,when_label,poster_path,button_label,button_link,sort_order')
    .eq('is_running', true)
    .order('sort_order')
  if (error) throw error
  return z.array(promotionSchema).parse(data)
}
