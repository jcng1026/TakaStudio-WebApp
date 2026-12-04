// The enquiry form's state and the checks it runs before sending (spec 1.5.4). The database runs the
// same checks again on submit (public.submit_enquiry); these only give the customer quick feedback.
import { DATE_RE, formatTime, studioDate, studioInstant } from '../../lib/dates'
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

const TIME_RE = /^([01]\d|2[0-3]):[03]0$/
const param = (params: URLSearchParams, key: string, re: RegExp) => {
  const value = params.get(key) ?? ''
  return re.test(value) ? value : ''
}

/** A new draft, filled in from the link: ?theme=<slug>, and from the calendar ?date=YYYY-MM-DD with
 * ?start=HH:MM and ?end=HH:MM. Unknown or malformed values are left empty. */
export function initialDraft(params: URLSearchParams, themes: Theme[], idempotencyKey: string) {
  const theme = themes.find((t) => t.slug === params.get('theme'))
  const date = param(params, 'date', DATE_RE)
  const start = date ? param(params, 'start', TIME_RE) : ''
  const end = start ? param(params, 'end', TIME_RE) : ''
  const draft: EnquiryDraft = {
    idempotencyKey,
    packageId: 'basic',
    date,
    start,
    end: end > start ? end : '',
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

/** What a direct link fills in (spec 1.5.5): package, themes, date, time, the request and the handle. */
export interface LinkPrefill {
  package_id: string
  theme_ids: string[]
  starts_at: string
  ends_at: string
  ig_handle: string | null
  special_request: string
}

/** A new draft filled in from a direct link. */
export function draftFromLink(link: LinkPrefill, idempotencyKey: string): EnquiryDraft {
  return {
    ...initialDraft(new URLSearchParams(), [], idempotencyKey),
    packageId: link.package_id,
    date: studioDate(new Date(link.starts_at)),
    start: formatTime(link.starts_at),
    end: formatTime(link.ends_at),
    themeIds: link.theme_ids,
    specialRequest: link.special_request,
    igHandle: link.ig_handle ?? '',
  }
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
  isPeopleRuleLifted = false,
): Record<string, string> {
  const problems: Record<string, string> = {}
  if (!pkg) problems.package = 'Choose a package.'
  if (!draft.date || !draft.start || !draft.end)
    problems.time = 'Choose a date, start and end time.'
  if (pkg?.theme_count && (draft.themeIds.length < 1 || draft.themeIds.length > pkg.theme_count))
    problems.themes = `Choose 1 to ${pkg.theme_count} theme${pkg.theme_count === 1 ? '' : 's'}.`
  const people = peopleProblem(draft.people, isPeopleRuleLifted)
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
  linkToken?: string,
): EnquiryPayload {
  const themeIds = pkg.theme_count === null ? [] : draft.themeIds
  return {
    ...(linkToken ? { link_token: linkToken } : {}),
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
