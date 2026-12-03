// The enquiry form's state and the checks it runs before sending (spec 1.5.4). The database runs the
// same checks again on submit (public.submit_enquiry); these only give the customer quick feedback.
import { studioInstant } from '../../lib/dates'
import type { Package, Theme } from '../catalog/api'
import type { EnquiryPayload, Terms } from './enquiryApi'
import { peopleProblem, type Person } from './participants'

export type NsfwChoice = 'no' | 'slight' | 'moderate' | 'heavy'

export interface EnquiryDraft {
  idempotencyKey: string
  packageId: string
  date: string // YYYY-MM-DD, studio date
  start: string // HH:MM
  end: string
  themeIds: string[]
  acknowledged: string[] // partly reserved themes the customer accepted
  people: Person[]
  appliances: string
  nsfw: NsfwChoice
  specialRequest: string
  igHandle: string
  name: string
  phone: string
  termsAccepted: boolean
  privacyAccepted: boolean
}

/** A new draft, with the theme from the link (?theme=<slug>) chosen when it is a known theme. */
export function initialDraft(params: URLSearchParams, themes: Theme[], idempotencyKey: string) {
  const theme = themes.find((t) => t.slug === params.get('theme'))
  const draft: EnquiryDraft = {
    idempotencyKey,
    packageId: 'basic',
    date: '',
    start: '',
    end: '',
    themeIds: theme ? [theme.id] : [],
    acknowledged: [],
    people: [
      { nickname: '', role: 'model', isStudent: false },
      { nickname: '', role: 'photographer', isStudent: false },
    ],
    appliances: '',
    nsfw: 'no',
    specialRequest: '',
    igHandle: '',
    name: '',
    phone: '',
    termsAccepted: false,
    privacyAccepted: false,
  }
  return draft
}

/** Themes that can be enquired on a studio date: listed and running that day (private.theme_bookable_on). */
export function themesOnDate(themes: Theme[], date: string): Theme[] {
  if (!date) return []
  return themes.filter(
    (t) =>
      t.status !== 'disabled' &&
      t.status !== 'deleted' &&
      (!t.available_from || date >= t.available_from) &&
      (!t.available_to || date <= t.available_to),
  )
}

/** '@Rei.Cosplay ' -> 'rei.cosplay' (Instagram handles are not case-sensitive). */
export function normaliseHandle(value: string): string {
  return value.trim().replace(/^@/, '').toLowerCase()
}

export const HANDLE_RE = /^[a-z0-9._]{1,30}$/

/** Messages per field for what is missing or wrong. Empty when the draft can be sent. */
export function draftProblems(
  draft: EnquiryDraft,
  pkg: Package | undefined,
): Record<string, string> {
  const problems: Record<string, string> = {}
  if (!pkg) problems.package = 'Choose a package.'
  if (!draft.date || !draft.start || !draft.end)
    problems.time = 'Choose a date, start and end time.'
  if (pkg?.theme_count && (draft.themeIds.length < 1 || draft.themeIds.length > pkg.theme_count))
    problems.themes = `Choose 1 to ${pkg.theme_count} theme${pkg.theme_count === 1 ? '' : 's'}.`
  const people = peopleProblem(draft.people)
  if (people) problems.participants = people
  if (!HANDLE_RE.test(normaliseHandle(draft.igHandle)))
    problems.ig_handle = 'Use your Instagram handle: letters, numbers, dots and underscores.'
  if (!draft.name.trim()) problems.name = 'Add your name.'
  if (!/^[0-9]{9,15}$/.test(draft.phone.replace(/[\s+()-]/g, '')))
    problems.phone = 'Add a phone number, e.g. 012-345 6789.'
  if (!draft.termsAccepted) problems.terms = 'Please accept the booking terms.'
  if (!draft.privacyAccepted) problems.privacy = 'Please read and accept the privacy notice.'
  return problems
}

/** What the enquiry-submit function receives. Full Studio sends no themes: the database adds them all. */
export function toPayload(
  draft: EnquiryDraft,
  pkg: Package,
  terms: { terms: Terms; privacy: Terms },
): EnquiryPayload {
  const themeIds = pkg.theme_count === null ? [] : draft.themeIds
  return {
    idempotency_key: draft.idempotencyKey,
    package_id: pkg.id,
    theme_ids: themeIds,
    acknowledged_theme_ids: draft.acknowledged.filter((id) => themeIds.includes(id)),
    start: studioInstant(draft.date, draft.start),
    end: studioInstant(draft.date, draft.end),
    customer: {
      ig_handle: normaliseHandle(draft.igHandle),
      name: draft.name.trim(),
      phone: draft.phone.trim(),
    },
    participants: draft.people.map((p) => ({
      nickname: p.nickname.trim(),
      role: p.role,
      is_student: p.isStudent,
    })),
    appliances: draft.appliances.trim(),
    nsfw: draft.nsfw === 'no' ? { enabled: false } : { enabled: true, level: draft.nsfw },
    special_request: draft.specialRequest.trim(),
    terms_version_id: draft.termsAccepted ? terms.terms.id : null,
    privacy_version_id: draft.privacyAccepted ? terms.privacy.id : null,
  }
}
