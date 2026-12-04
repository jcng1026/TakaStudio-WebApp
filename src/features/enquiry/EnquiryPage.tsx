import { useState } from 'react'
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { Icon } from '../../components/Icon'
import { LoadState, PageShell } from '../../components/PageShell'
import { Turnstile } from '../../components/Turnstile'
import { studioDate, studioInstant } from '../../lib/dates'
import { gap } from '../../lib/style'
import type { Package, Theme } from '../catalog/api'
import { usePackages, useThemes } from '../catalog/queries'
import { draftProblems, initialDraft, themesOnDate, toPayload, type EnquiryDraft } from './draft'
import {
  checkEnquiry,
  submitEnquiry,
  SubmitError,
  type StudioSettings,
  type Terms,
  type TimeChoice,
} from './enquiryApi'
import { EnquiryDetailsSections } from './EnquiryDetailsSections'
import { EnquirySummary } from './EnquirySummary'
import { useEnquirySetup } from './queries'
import { ThemePicker } from './ThemePicker'
import { Section } from './Section'
import { TimeFields } from './TimeFields'

// The enquiry form (spec 1.5.4, AC-03 to AC-05). The calendar opens it with a theme, date and time filled in;
// direct enquiry links (AC-11) open it filled in by the studio and send the link's token with it.

export function EnquiryPage() {
  const themes = useThemes()
  const packages = usePackages()
  const setup = useEnquirySetup()
  if (!themes.data || !packages.data || !setup.data) {
    const isError = themes.isError || packages.isError || setup.isError
    return (
      <PageShell>
        <LoadState isError={isError} />
      </PageShell>
    )
  }
  return (
    <PageShell>
      <EnquiryForm
        themes={themes.data}
        packages={packages.data}
        settings={setup.data.settings}
        terms={setup.data.terms}
      />
    </PageShell>
  )
}

/** A direct enquiry link the form came from. */
export interface FormLink {
  token: string
  /** The studio lifted the 1 model and 1 photographer rule for this link. */
  isPeopleRuleLifted: boolean
}

interface FormProps {
  themes: Theme[]
  packages: Package[]
  settings: StudioSettings
  terms: { terms: Terms; privacy: Terms }
  /** A filled-in draft, from a direct link; otherwise the form reads the page's query string. */
  initial?: EnquiryDraft
  link?: FormLink
}

const TIME_MESSAGES: Record<string, string> = {
  IN_THE_PAST: 'Choose a time in the future.',
  OUTSIDE_HOURS: 'Choose a time inside opening hours.',
  SHORTER_THAN_PACKAGE: 'This package needs a longer booking.',
  TOO_SHORT: 'The minimum booking is 1 hour.',
}

export function EnquiryForm({ themes, packages, settings, terms, initial, link }: FormProps) {
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [draft, setDraft] = useState(
    () => initial ?? initialDraft(params, themes, crypto.randomUUID()),
  )
  const isPeopleRuleLifted = link?.isPeopleRuleLifted ?? false
  const [images, setImages] = useState<Blob[]>([])
  const [captcha, setCaptcha] = useState<string | null>(null)
  const [captchaReset, setCaptchaReset] = useState(0)
  const [showProblems, setShowProblems] = useState(false)
  const [serverFields, setServerFields] = useState<Record<string, string>>({})
  const [formError, setFormError] = useState<string | null>(null)

  const pkg = packages.find((p) => p.id === draft.packageId) ?? packages[0]
  const candidates = themesOnDate(themes, draft.date)
  const time: TimeChoice | null =
    draft.date && draft.start && draft.end
      ? {
          packageId: pkg.id,
          start: studioInstant(draft.date, draft.start),
          end: studioInstant(draft.date, draft.end),
        }
      : null

  const check = useQuery({
    queryKey: ['enquiry-check', time, candidates.map((t) => t.id), draft.themeIds],
    queryFn: () =>
      checkEnquiry(
        time!,
        candidates.map((t) => t.id),
        draft.themeIds,
      ),
    enabled: time !== null && candidates.length > 0,
    staleTime: 30_000, // spec 2.3: availability is cached for 30 seconds and re-checked on submit
    placeholderData: keepPreviousData,
  })
  const checks = time ? new Map(check.data?.themes.map((c) => [c.theme_id, c])) : undefined
  const blocked = (id: string) => {
    const state = checks?.get(id)?.state
    return state === 'reserved' || state === 'partial' || state === 'closed'
  }
  const pricedThemeIds =
    pkg.theme_count === null
      ? candidates.filter((t) => !blocked(t.id)).map((t) => t.id)
      : draft.themeIds

  const update = (change: Partial<EnquiryDraft>) => {
    setDraft((d) => ({ ...d, ...change }))
    setServerFields({})
  }

  const problems = draftProblems(draft, pkg, isPeopleRuleLifted)
  const timeCode = time ? check.data?.time_error : null
  if (timeCode) problems.time = TIME_MESSAGES[timeCode] ?? 'Choose another time.'
  const unconfirmed = draft.themeIds.filter(
    (id) => checks?.get(id)?.state === 'partial' && !draft.acknowledged.includes(id),
  )
  if (pkg.theme_count !== 1 && unconfirmed.length > 0)
    problems.themes = 'Confirm the partly reserved theme, or pick another.'
  if (
    draft.themeIds.some(
      (id) => checks?.get(id)?.state === 'reserved' || (pkg.theme_count === 1 && blocked(id)),
    )
  )
    problems.themes = 'One of your themes is reserved for this time. Pick another.'

  const errorFor = (field: string) =>
    serverFields[field] ?? (showProblems ? problems[field] : undefined)

  const submit = useMutation({
    mutationFn: () =>
      submitEnquiry(toPayload(draft, pkg, terms, link?.token), captcha ?? '', images),
    onSuccess: (data) =>
      navigate(`/s/${data.token}`, {
        state: { justSent: true, overlapping: data.overlapping_count },
      }),
    onError: (e) => {
      setCaptchaReset((n) => n + 1)
      if (!(e instanceof SubmitError)) {
        setFormError('Something went wrong. Try again.')
        return
      }
      setServerFields(e.fields)
      setFormError(e.message)
      if (['ACK_REQUIRED', 'SLOT_RESERVED', 'THEME_NOT_BOOKABLE', 'NOT_FOUND'].includes(e.code))
        void queryClient.invalidateQueries({ queryKey: ['enquiry-check'] })
      if (e.code === 'TERMS_CHANGED')
        void queryClient.invalidateQueries({ queryKey: ['enquiry-setup'] })
    },
  })

  function onSubmit(event: React.FormEvent) {
    event.preventDefault()
    setFormError(null)
    setShowProblems(true)
    if (Object.keys(problems).length > 0) {
      setFormError('Please check the highlighted fields.')
      return
    }
    if (!captcha) {
      setFormError('Please complete the "verify you are human" check.')
      return
    }
    submit.mutate()
  }

  const deadlineDays = Math.round(settings.payment_deadline_hours / 24)
  return (
    <section className="wrap" style={{ paddingTop: 16, paddingBottom: 40 }}>
      <h1 className="display h2" style={{ marginBottom: 6 }}>
        Enquire
      </h1>
      <p className="sec small" style={{ marginBottom: 20 }}>
        {link
          ? 'We filled this in for you. Change anything you like, add your details and send it.'
          : "Takes about 3 minutes. You'll get a private link to follow your enquiry."}
      </p>
      <div className="cols aside">
        <form
          id="enquiry-form"
          className="stack"
          style={gap('28px')}
          onSubmit={onSubmit}
          noValidate
        >
          <Section n="01" title="Package" error={errorFor('package')}>
            <div className="cols c2" style={gap('8px')}>
              {packages.map((p) => (
                <label key={p.id} className={`opt ${p.id === pkg.id ? 'on' : ''}`}>
                  <input
                    type="radio"
                    name="package"
                    className="sr-only"
                    checked={p.id === pkg.id}
                    onChange={() =>
                      update({
                        packageId: p.id,
                        themeIds: p.theme_count ? draft.themeIds.slice(0, p.theme_count) : [],
                        end: '',
                      })
                    }
                  />
                  <span className={`radio ${p.id === pkg.id ? 'on' : ''}`} aria-hidden="true" />
                  <div className="small">
                    <div className="strong">{p.name}</div>
                    <div className="sec">
                      {p.included_people} people ·{' '}
                      {p.theme_count === null
                        ? 'all themes'
                        : `${p.theme_count} theme${p.theme_count === 1 ? '' : 's'}`}{' '}
                      · {p.duration_hours ? `${p.duration_hours} hours` : 'hourly'}
                    </div>
                  </div>
                </label>
              ))}
            </div>
          </Section>

          <Section n="02" title="Date and time" error={errorFor('time')}>
            <TimeFields
              draft={draft}
              pkg={pkg}
              settings={settings}
              today={studioDate()}
              onChange={(change) => {
                const next = { ...draft, ...change }
                const open = themesOnDate(themes, next.date).map((t) => t.id)
                update({ ...change, themeIds: next.themeIds.filter((id) => open.includes(id)) })
              }}
            />
            {time && check.data && check.data.overlapping_count > 0 && (
              <div className="note-box warn" role="status" style={{ marginTop: 12 }}>
                <Icon name="alert" />
                <div className="small">
                  <div className="strong">
                    {check.data.overlapping_count} other enquir
                    {check.data.overlapping_count === 1 ? 'y overlaps' : 'ies overlap'} this time
                  </div>
                  <div className="sec">
                    You can still send yours. We review them in order, and only one can be
                    confirmed.
                  </div>
                </div>
              </div>
            )}
          </Section>

          <Section
            n="03"
            title="Themes"
            hint={pkg.theme_count ? `Pick up to ${pkg.theme_count}` : 'All themes'}
            error={errorFor('themes')}
          >
            <ThemePicker
              pkg={pkg}
              themes={candidates}
              checks={checks}
              selected={draft.themeIds}
              acknowledged={draft.acknowledged}
              onToggle={(id) =>
                update({
                  themeIds:
                    pkg.theme_count === 1
                      ? [id]
                      : draft.themeIds.includes(id)
                        ? draft.themeIds.filter((x) => x !== id)
                        : [...draft.themeIds, id],
                })
              }
              onAcknowledge={(id, accepted) =>
                update(
                  accepted
                    ? { acknowledged: [...draft.acknowledged, id] }
                    : { themeIds: draft.themeIds.filter((x) => x !== id) },
                )
              }
            />
          </Section>

          <EnquiryDetailsSections
            draft={draft}
            pkg={pkg}
            images={images}
            terms={terms}
            errorFor={errorFor}
            onChange={update}
            onImagesChange={setImages}
            isPeopleRuleLifted={isPeopleRuleLifted}
          />

          <div className="stack" style={gap('12px')}>
            <Turnstile onToken={setCaptcha} resetKey={captchaReset} />
            {formError && (
              <p className="small bad-text" role="alert">
                {formError}
              </p>
            )}
            <button
              type="submit"
              className="btn"
              disabled={submit.isPending}
              style={{ alignSelf: 'flex-start' }}
            >
              {submit.isPending ? 'Sending…' : 'Send enquiry'}
            </button>
            <p className="small muted">
              Nothing to pay yet. We review your enquiry first, then you have {deadlineDays} day
              {deadlineDays === 1 ? '' : 's'} to pay in full.{' '}
              <Link className="link" to="/#how">
                How booking works
              </Link>
            </p>
          </div>
        </form>
        <EnquirySummary
          draft={draft}
          pkg={pkg}
          time={time}
          themes={themes}
          pricedThemeIds={pricedThemeIds}
        />
      </div>
    </section>
  )
}
