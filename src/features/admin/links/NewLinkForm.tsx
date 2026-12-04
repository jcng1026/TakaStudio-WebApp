import { useMutation, useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { Icon } from '../../../components/Icon'
import { formatDay, studioDate, studioInstant } from '../../../lib/dates'
import { gap } from '../../../lib/style'
import type { Package, Theme } from '../../catalog/api'
import { formatRinggit } from '../../catalog/pricing'
import { calendarThemes } from '../../calendar/month'
import { normaliseHandle, themesOnDate } from '../../enquiry/draft'
import { checkEnquiry, quoteEnquiry, type StudioSettings } from '../../enquiry/enquiryApi'
import { endOptions, minimumHours, startOptions } from '../../enquiry/timeSlots'
import {
  createLink,
  linkErrorText,
  OpenLinkError,
  type CreatedLink,
  type LinkKind,
  type NewLink,
} from './linksApi'

// The "New link" panel (spec 1.5.5 direct links): the studio fills in what it agreed with the customer in the
// DM. The database refuses reserved time and checks the same rules as the enquiry form.

const EXPIRY_OPTIONS: { label: string; hours: number | null }[] = [
  { label: 'Studio default', hours: null },
  { label: '24 hours', hours: 24 },
  { label: '48 hours', hours: 48 },
  { label: '3 days', hours: 72 },
  { label: '7 days', hours: 168 },
]
const PRICE_RE = /^\d{1,7}$/
const HOUR_MS = 3_600_000

const hoursFromNow = (hours: number) => new Date(Date.now() + hours * HOUR_MS).toISOString()

export interface LinkSummary extends CreatedLink {
  kind: LinkKind
  themes: string
  startsAt: string
  endsAt: string
  total: number | null
  handle: string
}

interface Props {
  themes: Theme[]
  packages: Package[]
  settings: StudioSettings
  onCreated: (link: LinkSummary) => void
}

export function NewLinkForm({ themes, packages, settings, onCreated }: Props) {
  const today = studioDate()
  const [kind, setKind] = useState<LinkKind>('reservation')
  const [packageId, setPackageId] = useState(packages[0]?.id ?? '')
  const [chosen, setChosen] = useState<string[]>([])
  const [date, setDate] = useState(today)
  const [start, setStart] = useState('')
  const [end, setEnd] = useState('')
  const [price, setPrice] = useState('')
  const [expiryHours, setExpiryHours] = useState<number | null>(null)
  const [handle, setHandle] = useState('')
  const [specialRequest, setSpecialRequest] = useState('')
  const [isPeopleRuleLifted, setPeopleRuleLifted] = useState(false)
  const [openLinks, setOpenLinks] = useState<number | null>(null)
  const [error, setError] = useState<string | null>(null)

  const pkg = packages.find((p) => p.id === packageId) ?? packages[0]
  const isFullStudio = pkg.theme_count === null
  const open = themesOnDate(calendarThemes(themes), date)
  const themeIds = isFullStudio
    ? open.map((t) => t.id)
    : chosen.filter((id) => open.some((t) => t.id === id))
  const minHours = minimumHours(pkg.duration_hours)
  const starts = startOptions(settings.opens_at, settings.closes_at, minHours)
  const startTime = starts.includes(start) ? start : (starts[0] ?? '')
  const ends = startTime ? endOptions(startTime, settings.closes_at, minHours) : []
  const endTime = ends.includes(end) ? end : (ends[0] ?? '')
  const time =
    date && startTime && endTime
      ? {
          packageId: pkg.id,
          start: studioInstant(date, startTime),
          end: studioInstant(date, endTime),
        }
      : null
  const isComplete = time !== null && themeIds.length > 0

  const check = useQuery({
    queryKey: ['admin', 'link-check', time, themeIds],
    queryFn: () => checkEnquiry(time!, themeIds, themeIds),
    enabled: isComplete,
  })
  const quote = useQuery({
    queryKey: ['admin', 'link-quote', time, themeIds],
    queryFn: () => quoteEnquiry(pkg.id, time, themeIds, pkg.included_people, 0),
    enabled: isComplete && kind === 'reservation',
  })

  const total =
    kind === 'reservation' ? (price.trim() ? Number(price) : (quote.data?.total ?? null)) : null
  const create = useMutation({
    mutationFn: (override: boolean) => {
      const link: NewLink = {
        kind,
        packageId: pkg.id,
        themeIds,
        start: time!.start,
        end: time!.end,
        handle,
        specialRequest,
        total,
        isPeopleRuleLifted,
        expiresAt: expiryHours ? hoursFromNow(expiryHours) : null,
      }
      return createLink(link, override)
    },
    onSuccess: (created) => {
      setOpenLinks(null)
      onCreated({
        ...created,
        kind,
        themes: open
          .filter((t) => themeIds.includes(t.id))
          .map((t) => t.title)
          .join(', '),
        startsAt: time!.start,
        endsAt: time!.end,
        total,
        handle: normaliseHandle(handle),
      })
    },
    onError: (e) => {
      if (e instanceof OpenLinkError) setOpenLinks(e.count)
      else setError(e instanceof Error ? e.message : 'Something went wrong.')
    },
  })

  function submit(override: boolean) {
    setError(null)
    if (!isComplete) return setError('Pick the themes, date and time.')
    if (
      kind === 'reservation' &&
      (total === null || (price.trim() && !PRICE_RE.test(price.trim())))
    )
      return setError('Enter a price in whole ringgit.')
    create.mutate(override)
  }

  const toggle = (id: string) =>
    setChosen((c) =>
      c.includes(id)
        ? c.filter((x) => x !== id)
        : pkg.theme_count === 1
          ? [id]
          : [...c, id].slice(-(pkg.theme_count ?? 1)),
    )

  return (
    <form
      className="panel stack"
      style={gap('14px')}
      onSubmit={(e) => {
        e.preventDefault()
        submit(false)
      }}
      noValidate
    >
      <span className="strong">New link</span>
      <div className="cols c2" style={{ gap: 8 }} role="radiogroup" aria-label="Kind of link">
        <KindOption
          isOn={kind === 'enquiry'}
          title="Enquiry link"
          text="Pre-filled, customer can edit, you still review it"
          onPick={() => setKind('enquiry')}
        />
        <KindOption
          isOn={kind === 'reservation'}
          title="Reservation link"
          text="Fixed time and price, reserved on submit"
          onPick={() => setKind('reservation')}
        />
      </div>
      <div className="cols c2" style={{ gap: 12 }}>
        <label className="field">
          <span>Package</span>
          <select
            className="input"
            value={pkg.id}
            onChange={(e) => {
              setPackageId(e.target.value)
              setChosen([])
            }}
          >
            {packages.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>Date</span>
          <input
            type="date"
            className="input"
            min={today}
            value={date}
            onChange={(e) => setDate(e.target.value)}
          />
        </label>
        <label className="field">
          <span>Start</span>
          <select className="input" value={startTime} onChange={(e) => setStart(e.target.value)}>
            {starts.map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>End</span>
          <select className="input" value={endTime} onChange={(e) => setEnd(e.target.value)}>
            {ends.map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
        </label>
      </div>
      <fieldset className="stack" style={gap('6px')}>
        <legend className="label">
          {isFullStudio
            ? 'Themes: every theme free for the whole time'
            : `Theme${pkg.theme_count === 1 ? '' : `s (up to ${pkg.theme_count})`}`}
        </legend>
        {open.length === 0 && <p className="small sec">No themes are open on this day.</p>}
        {!isFullStudio &&
          open.map((t) => (
            <label key={t.id} className="check">
              <input
                type="checkbox"
                checked={themeIds.includes(t.id)}
                onChange={() => toggle(t.id)}
              />
              <span>{t.title}</span>
            </label>
          ))}
      </fieldset>
      <Availability
        isPending={isComplete && check.isPending}
        check={check.data}
        kind={kind}
        themes={open}
        when={date && startTime ? `${startTime}–${endTime} on ${formatDay(time!.start)}` : ''}
      />
      <div className="cols c2" style={{ gap: 12 }}>
        {kind === 'reservation' && (
          <label className="field">
            <span>Price (RM)</span>
            <input
              className="input num"
              inputMode="numeric"
              value={price}
              placeholder={quote.data ? String(quote.data.total) : ''}
              onChange={(e) => setPrice(e.target.value)}
            />
            {quote.data && <small>Standard: {formatRinggit(quote.data.total)}</small>}
          </label>
        )}
        <label className="field">
          <span>Expires after</span>
          <select
            className="input"
            value={expiryHours ?? ''}
            onChange={(e) => setExpiryHours(e.target.value ? Number(e.target.value) : null)}
          >
            {EXPIRY_OPTIONS.map((o) => (
              <option key={o.label} value={o.hours ?? ''}>
                {o.label}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>Customer&apos;s Instagram (optional)</span>
          <input
            className="input"
            value={handle}
            placeholder="@handle"
            autoCapitalize="none"
            onChange={(e) => setHandle(e.target.value)}
          />
        </label>
        <label className="field" style={{ gridColumn: '1 / -1' }}>
          <span>Special request (optional)</span>
          <textarea
            className="input area"
            maxLength={1000}
            value={specialRequest}
            onChange={(e) => setSpecialRequest(e.target.value)}
          />
        </label>
      </div>
      <label className="check">
        <input
          type="checkbox"
          checked={isPeopleRuleLifted}
          onChange={(e) => setPeopleRuleLifted(e.target.checked)}
        />
        <span>Allow any group (lift the model and photographer rule)</span>
      </label>
      {openLinks !== null && (
        <div className="note-box warn" role="alert">
          <Icon name="alert" />
          <div className="small stack" style={gap('8px')}>
            <div>
              {openLinks === 1
                ? 'Another open link covers this time.'
                : `${openLinks} other open links cover this time.`}{' '}
              The first customer to send theirs gets it.
            </div>
            <button
              type="button"
              className="btn sm quiet"
              style={{ alignSelf: 'flex-start' }}
              disabled={create.isPending}
              onClick={() => submit(true)}
            >
              Create it anyway
            </button>
          </div>
        </div>
      )}
      {error && (
        <p className="small bad-text" role="alert">
          {error}
        </p>
      )}
      <button type="submit" className="btn" disabled={create.isPending}>
        {create.isPending ? 'Creating…' : 'Create link'}
      </button>
    </form>
  )
}

function KindOption({
  isOn,
  title,
  text,
  onPick,
}: {
  isOn: boolean
  title: string
  text: string
  onPick: () => void
}) {
  return (
    <label className={`opt ${isOn ? 'on' : ''}`}>
      <input type="radio" name="link-kind" className="sr-only" checked={isOn} onChange={onPick} />
      <span className={`radio ${isOn ? 'on' : ''}`} aria-hidden="true" />
      <div className="small">
        <div className="strong">{title}</div>
        <div className="sec">{text}</div>
      </div>
    </label>
  )
}

function Availability({
  isPending,
  check,
  kind,
  themes,
  when,
}: {
  isPending: boolean
  check: Awaited<ReturnType<typeof checkEnquiry>> | undefined
  kind: LinkKind
  themes: Theme[]
  when: string
}) {
  if (isPending || !check) return null
  if (check.time_error)
    return <Note tone="warn" text={linkErrorText(check.time_error) ?? 'Check the time.'} />
  const title = (id: string) => themes.find((t) => t.id === id)?.title ?? 'A theme'
  const taken = check.themes.filter((t) => t.state === 'reserved' || t.state === 'partial')
  if (taken.length)
    return (
      <Note
        tone="bad"
        text={`${taken.map((t) => title(t.theme_id)).join(', ')} ${taken.length === 1 ? 'is' : 'are'} reserved for part of this time.`}
      />
    )
  const enquired = check.themes.filter((t) => t.state === 'enquired')
  if (enquired.length)
    return (
      <Note
        tone="warn"
        text={
          kind === 'reservation'
            ? `Free ${when}, but other enquiries are waiting for it. Sending the reservation closes them.`
            : `Free ${when}, with other enquiries waiting for it.`
        }
      />
    )
  return <Note tone="ok" text={`Free ${when}.`} />
}

function Note({ tone, text }: { tone: 'ok' | 'warn' | 'bad'; text: string }) {
  return (
    <div className={`note-box ${tone === 'bad' ? 'warn' : tone}`} role="status">
      <Icon name={tone === 'ok' ? 'check' : 'alert'} />
      <div className="small">{text}</div>
    </div>
  )
}
