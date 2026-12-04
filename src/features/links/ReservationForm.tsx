import { useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import { useNavigate } from 'react-router'
import { Icon } from '../../components/Icon'
import { Photo } from '../../components/Photo'
import { Turnstile } from '../../components/Turnstile'
import { formatDay, formatTime, formatWhen } from '../../lib/dates'
import { gap } from '../../lib/style'
import type { Package, Theme } from '../catalog/api'
import { formatRinggit } from '../catalog/pricing'
import { draftFromLink, draftProblems, toPayload, type EnquiryDraft } from '../enquiry/draft'
import { submitEnquiry, SubmitError, type Terms } from '../enquiry/enquiryApi'
import { EnquiryDetailsSections } from '../enquiry/EnquiryDetailsSections'
import type { DirectLink } from './linkApi'

// A reservation link (spec 1.5.5, AC-12): package, themes, time and price are fixed by the studio; the
// customer adds who is coming, NSFW level, requests and contact details. Sending it reserves the time
// (the database refuses it if someone else got there first) with the booking left to pay.

interface Props {
  link: DirectLink
  token: string
  themes: Theme[]
  packages: Package[]
  terms: { terms: Terms; privacy: Terms }
}

export function ReservationForm({ link, token, themes, packages, terms }: Props) {
  const navigate = useNavigate()
  const pkg = packages.find((p) => p.id === link.package_id) ?? packages[0]
  const chosen = themes.filter((t) => link.theme_ids.includes(t.id))
  const [draft, setDraft] = useState(() => draftFromLink(link, crypto.randomUUID()))
  const [images, setImages] = useState<Blob[]>([])
  const [captcha, setCaptcha] = useState<string | null>(null)
  const [captchaReset, setCaptchaReset] = useState(0)
  const [showProblems, setShowProblems] = useState(false)
  const [serverFields, setServerFields] = useState<Record<string, string>>({})
  const [formError, setFormError] = useState<string | null>(null)

  const problems = draftProblems(draft, pkg, link.bypass_participant_limit)
  const errorFor = (field: string) =>
    serverFields[field] ?? (showProblems ? problems[field] : undefined)
  const update = (change: Partial<EnquiryDraft>) => {
    setDraft((d) => ({ ...d, ...change }))
    setServerFields({})
  }

  const submit = useMutation({
    mutationFn: () => submitEnquiry(toPayload(draft, pkg, terms, token), captcha ?? '', images),
    onSuccess: (data) => navigate(`/s/${data.token}`, { state: { justSent: true } }),
    onError: (e) => {
      setCaptchaReset((n) => n + 1)
      if (!(e instanceof SubmitError)) {
        setFormError('Something went wrong. Try again.')
        return
      }
      setServerFields(e.fields)
      setFormError(e.message)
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

  return (
    <section className="wrap" style={{ paddingTop: 16, paddingBottom: 40 }}>
      <h1 className="display h2" style={{ marginBottom: 6 }}>
        Reserve your time
      </h1>
      <p className="sec small" style={{ marginBottom: 20 }}>
        We set the time and price for you. Add who is coming and your details, and the time is yours
        once you send it.
      </p>
      <div className="cols aside">
        <form className="stack" style={gap('28px')} onSubmit={onSubmit} noValidate>
          <EnquiryDetailsSections
            draft={draft}
            pkg={pkg}
            images={images}
            terms={terms}
            errorFor={errorFor}
            onChange={update}
            onImagesChange={setImages}
            isPeopleRuleLifted={link.bypass_participant_limit}
          />
          <div className="stack" style={gap('12px')}>
            <Turnstile onToken={setCaptcha} resetKey={captchaReset} />
            {(formError || errorFor('time') || errorFor('themes')) && (
              <p className="small bad-text" role="alert">
                {formError}
                {errorFor('time') && ` ${errorFor('time')}`}
                {errorFor('themes') && ` ${errorFor('themes')}`}
              </p>
            )}
            <button
              type="submit"
              className="btn"
              disabled={submit.isPending}
              style={{ alignSelf: 'flex-start' }}
            >
              {submit.isPending ? 'Reserving…' : 'Reserve this time'}
            </button>
            <p className="small muted">
              The time is only held once you send this. If someone else books it first, we&apos;ll
              help you find another.
            </p>
          </div>
        </form>
        <aside className="stack" style={{ ...gap('12px'), alignSelf: 'start' }}>
          <div className="panel stack" style={gap('12px')}>
            <div className="label">Your booking</div>
            <div className="row" style={gap('12px')}>
              <Photo path={chosen[0]?.theme_photos[0]?.storage_path} className="thumb56" />
              <div className="small">
                <div className="strong">
                  {pkg.name} · {chosen.map((t) => t.title).join(', ')}
                </div>
                <div className="sec num">{formatWhen(link.starts_at, link.ends_at)}</div>
              </div>
            </div>
            <div className="divider" />
            <div className="sum total">
              <span>Price</span>
              <span className="num">{formatRinggit(link.total ?? 0)}</span>
            </div>
            <p className="small muted">
              Agreed with the studio. You pay it after reserving; the address appears on your status
              page once it&apos;s paid.
            </p>
          </div>
          <div className="note-box" role="note">
            <Icon name="clock" />
            <div className="small sec">
              This link works once, until {formatDay(link.expires_at)},{' '}
              {formatTime(link.expires_at)}.
            </div>
          </div>
        </aside>
      </div>
    </section>
  )
}
