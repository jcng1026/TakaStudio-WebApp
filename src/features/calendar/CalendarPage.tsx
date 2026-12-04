import { useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { Icon } from '../../components/Icon'
import { LoadState, PageShell } from '../../components/PageShell'
import { formatDate, formatDay, studioDate, studioInstant } from '../../lib/dates'
import { gap } from '../../lib/style'
import type { Theme } from '../catalog/api'
import { useThemes } from '../catalog/queries'
import { themesOnDate } from '../enquiry/draft'
import type { StudioSettings } from '../enquiry/enquiryApi'
import { fromMinutes, minimumHours, toMinutes } from '../enquiry/timeSlots'
import { useMonthAvailability, useStudioSettings } from './availabilityApi'
import {
  addMonths,
  calendarThemes,
  freeRanges,
  isDate,
  monthKey,
  monthLabel,
  monthWeeks,
  parseMonth,
  rangesOnDay,
  rangeText,
  slotKind,
  type DayRange,
  type Taken,
} from './month'

// The public availability calendar (spec 1.5.5 "Public calendar", AC-02): one theme at a time, a month view on
// desktop and day bars on phones, reserved and enquired time without names. Picking free time on a day opens
// the enquiry form already filled in. Everything is in Malaysia time.

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

export function CalendarPage() {
  const themes = useThemes()
  const settings = useStudioSettings()
  if (!themes.data || !settings.data)
    return (
      <PageShell>
        <LoadState isError={themes.isError || settings.isError} />
      </PageShell>
    )
  return (
    <PageShell>
      <Calendar themes={calendarThemes(themes.data)} settings={settings.data} />
    </PageShell>
  )
}

interface Day {
  date: string
  ranges: DayRange[]
  isClosed: boolean
  isPast: boolean
}

function Calendar({ themes, settings }: { themes: Theme[]; settings: StudioSettings }) {
  const [params, setParams] = useSearchParams()
  const today = studioDate()
  const theme = themes.find((t) => t.slug === params.get('theme')) ?? themes[0]
  const picked = params.get('date')
  const selected = isDate(picked) ? picked : null
  const month = parseMonth(params.get('month')) ?? parseMonth(selected) ?? parseMonth(today)!
  const availability = useMonthAvailability(theme ? [theme.id] : [], month)
  const opens = toMinutes(settings.opens_at)
  const closes = toMinutes(settings.closes_at)

  const set = (change: Record<string, string | null>) => {
    const next = new URLSearchParams(params)
    for (const [k, v] of Object.entries(change)) {
      if (v === null) next.delete(k)
      else next.set(k, v)
    }
    setParams(next, { replace: true })
  }

  if (!theme)
    return (
      <section className="wrap section">
        <h1 className="display h2">Availability</h1>
        <p className="sec">No themes are open for booking right now.</p>
      </section>
    )

  const taken = availability.data ?? []
  const dayOf = (date: string): Day => ({
    date,
    ranges: rangesOnDay(taken, theme.id, date),
    isPast: date < today,
    isClosed: themesOnDate([theme], date).length === 0,
  })
  const weeks = monthWeeks(month)
  const days = weeks.flat().filter((d): d is string => d !== null)
  const canGoBack = monthKey(month) > monthKey(parseMonth(today)!)

  return (
    <section className="wrap stack" style={{ ...gap('16px'), paddingTop: 16, paddingBottom: 40 }}>
      <div className="row spread wrapr" style={gap('12px')}>
        <h1 className="display h2">Availability</h1>
        <div className="chips" role="group" aria-label="Theme">
          {themes.map((t) => (
            <button
              key={t.id}
              type="button"
              className={`chip ${t.id === theme.id ? 'on' : ''}`}
              aria-pressed={t.id === theme.id}
              onClick={() => set({ theme: t.slug })}
            >
              {t.title}
            </button>
          ))}
        </div>
      </div>
      <div className="row spread">
        <div className="row" style={gap('4px')}>
          <button
            type="button"
            className="iconbtn"
            aria-label="Previous month"
            disabled={!canGoBack}
            onClick={() => set({ month: monthKey(addMonths(month, -1)), date: null })}
          >
            <Icon name="chevronL" />
          </button>
          <span className="strong" aria-live="polite">
            {monthLabel(month)}
          </span>
          <button
            type="button"
            className="iconbtn"
            aria-label="Next month"
            onClick={() => set({ month: monthKey(addMonths(month, 1)), date: null })}
          >
            <Icon name="chevronR" />
          </button>
        </div>
        <Legend className="d-only" />
      </div>
      {availability.isError && (
        <p className="small bad-text" role="alert">
          The calendar could not load. Try again in a moment.
        </p>
      )}
      <div className="cols aside">
        <div>
          <div className="d-only" style={{ display: 'block' }}>
            <div className="month">
              {WEEKDAYS.map((w) => (
                <div key={w} className="wd">
                  {w}
                </div>
              ))}
              {weeks
                .flat()
                .map((date, i) =>
                  date ? (
                    <MonthCell
                      key={date}
                      day={dayOf(date)}
                      isToday={date === today}
                      isSelected={date === selected}
                      onPick={() => set({ date })}
                    />
                  ) : (
                    <div key={`out-${i}`} className="out" />
                  ),
                )}
            </div>
            <p className="small muted" style={{ marginTop: 10 }}>
              Times are Malaysia time. Names and details of other bookings are never shown.
            </p>
          </div>
          <div className="p-only stack" style={gap('2px')}>
            <div className="daybar" style={{ color: 'var(--muted)' }} aria-hidden="true">
              <span />
              <div className="row spread mono" style={{ fontSize: 10 }}>
                <span>{settings.opens_at.slice(0, 5)}</span>
                <span>{settings.closes_at.slice(0, 5)}</span>
              </div>
            </div>
            {days.map((date) => (
              <DayBar
                key={date}
                day={dayOf(date)}
                opens={opens}
                closes={closes}
                isToday={date === today}
                isSelected={date === selected}
                onPick={() => set({ date })}
              />
            ))}
          </div>
        </div>
        {selected ? (
          <DayPanel
            key={`${theme.id}-${selected}`}
            theme={theme}
            day={dayOf(selected)}
            opens={opens}
            closes={closes}
          />
        ) : (
          <div className="panel stack" style={gap('10px')}>
            <div className="label">Pick a day</div>
            <p className="small sec">
              Choose a day to see its free times for {theme.title}, then pick the time you want.
            </p>
            <Legend />
          </div>
        )}
      </div>
      <BookedList taken={taken} themeId={theme.id} days={days} today={today} />
    </section>
  )
}

function Legend({ className = '' }: { className?: string }) {
  return (
    <div className={`legend ${className}`}>
      <span>
        <i className="free" />
        Free
      </span>
      <span>
        <i className="enq" />
        Enquired
      </span>
      <span>
        <i className="res" />
        Reserved
      </span>
    </div>
  )
}

interface CellProps {
  day: Day
  isToday: boolean
  isSelected: boolean
  onPick: () => void
}

function MonthCell({ day, isToday, isSelected, onPick }: CellProps) {
  const unavailable = day.isPast || day.isClosed
  const classes = [isToday ? 'today' : '', day.isPast ? 'past' : '', day.isClosed ? 'blackout' : '']
  return (
    <div
      className={classes.join(' ')}
      style={isSelected ? { boxShadow: 'inset 0 0 0 1px var(--accent)' } : undefined}
    >
      <button
        type="button"
        className="daypick"
        disabled={unavailable}
        aria-pressed={isSelected}
        aria-label={formatDate(day.date)}
        onClick={onPick}
      >
        <span className="d">{Number(day.date.slice(8))}</span>
        {day.isClosed && !day.isPast ? (
          <span className="slot" style={{ color: 'var(--muted)' }}>
            Closed
          </span>
        ) : (
          !day.isPast &&
          day.ranges.map((r, i) => (
            <span key={i} className={`slot ${r.kind === 'reserved' ? 'res' : 'enq'}`}>
              {rangeText(r.from, r.to)}
            </span>
          ))
        )}
      </button>
    </div>
  )
}

const WEEKDAY = new Intl.DateTimeFormat('en-GB', { weekday: 'short', timeZone: 'UTC' })
const dayName = (date: string) =>
  `${WEEKDAY.format(new Date(`${date}T00:00:00Z`))} ${Number(date.slice(8))}`

function DayBar({
  day,
  opens,
  closes,
  isToday,
  isSelected,
  onPick,
}: CellProps & { opens: number; closes: number }) {
  if (day.isPast) return null
  const span = closes - opens
  const pos = (r: DayRange) => ({
    left: `${((Math.max(r.from, opens) - opens) / span) * 100}%`,
    width: `${((Math.min(r.to, closes) - Math.max(r.from, opens)) / span) * 100}%`,
  })
  return (
    <button
      type="button"
      className={`daybar ${isToday ? 'today' : ''} ${isSelected ? 'on' : ''}`}
      disabled={day.isClosed}
      aria-pressed={isSelected}
      onClick={onPick}
    >
      <span className="mono">{dayName(day.date)}</span>
      <div className="bar">
        {day.isClosed ? (
          <span className="small muted" style={{ paddingLeft: 6, lineHeight: '16px' }}>
            Closed
          </span>
        ) : (
          day.ranges.map((r, i) => (
            <i key={i} className={r.kind === 'reserved' ? 'res' : 'enq'} style={pos(r)} />
          ))
        )}
      </div>
    </button>
  )
}

const MIN_BOOKING_MINUTES = minimumHours(null) * 60 // the shortest hourly booking

/** The chosen day: its free and taken half hours, and a time to enquire about. */
function DayPanel({
  theme,
  day,
  opens,
  closes,
}: {
  theme: Theme
  day: Day
  opens: number
  closes: number
}) {
  const [start, setStart] = useState<number | null>(null)
  const [end, setEnd] = useState<number | null>(null)
  const slots: number[] = []
  for (let m = opens; m < closes; m += 30) slots.push(m)
  const free = freeRanges(day.ranges, opens, closes)
  const enquired = day.ranges.filter((r) => r.kind === 'enquired')
  const clashes =
    start !== null &&
    end !== null &&
    slots.some((m) => m >= start && m < end && slotKind(day.ranges, m) === 'reserved')

  // The second tap is the last half hour; a booking is at least an hour (Basic), so a start with no hour left
  // before closing cannot be picked as a one-slot booking.
  function pick(m: number) {
    if (start === null || end !== null || m < start || start + MIN_BOOKING_MINUTES > closes) {
      setStart(m)
      setEnd(null)
    } else setEnd(Math.max(m + 30, start + MIN_BOOKING_MINUTES))
  }

  const heading = (
    <div className="row spread">
      <div>
        <div className="label">Selected day</div>
        <div className="strong" style={{ fontSize: 18 }}>
          {formatDay(studioInstant(day.date, '12:00'))}
        </div>
      </div>
      <span className="tag">{theme.title}</span>
    </div>
  )
  if (day.isClosed || day.isPast)
    return (
      <div className="panel stack" style={gap('14px')}>
        {heading}
        <p className="small sec">
          {day.isPast ? 'This day has passed.' : `${theme.title} is not open on this day.`}
        </p>
      </div>
    )

  const query = new URLSearchParams({ theme: theme.slug, date: day.date })
  if (start !== null && end !== null && !clashes) {
    query.set('start', fromMinutes(start))
    query.set('end', fromMinutes(end))
  }
  return (
    <div className="panel stack" style={gap('14px')}>
      {heading}
      <Legend />
      <div className="times" role="group" aria-label="Times">
        {slots.map((m) => {
          const kind = slotKind(day.ranges, m)
          const isOn = start !== null && m >= start && m < (end ?? start + 30)
          return (
            <button
              key={m}
              type="button"
              className={
                isOn ? 'on' : kind === 'reserved' ? 'res' : kind === 'enquired' ? 'enq' : ''
              }
              disabled={kind === 'reserved'}
              aria-pressed={isOn}
              onClick={() => pick(m)}
            >
              {fromMinutes(m)}
            </button>
          )
        })}
      </div>
      <p className="small sec">
        {free.length === 0
          ? 'Fully booked on this day.'
          : `Free ${free.map(([a, b]) => rangeText(a, b)).join(' and ')}.`}
        {enquired.length > 0 &&
          ` ${enquired.map((r) => rangeText(r.from, r.to)).join(', ')} ${enquired.length === 1 ? 'has an enquiry' : 'have enquiries'} waiting for review; you can still ask for ${enquired.length === 1 ? 'it' : 'them'}.`}
      </p>
      {start !== null && end === null && (
        <p className="small muted">Now tap the last half hour you want.</p>
      )}
      {clashes && (
        <p className="small bad-text" role="alert">
          That time includes reserved time. Pick another.
        </p>
      )}
      {start !== null && end !== null && !clashes && (
        <div className="note-box" role="status">
          <Icon name="info" />
          <div className="small">
            You picked <b>{rangeText(start, end)}</b> ({(end - start) / 60} hour
            {end - start === 60 ? '' : 's'}).
          </div>
        </div>
      )}
      <Link className="btn block" to={`/enquire?${query.toString()}`}>
        {start !== null && end !== null && !clashes
          ? `Enquire for ${rangeText(start, end)}`
          : 'Enquire for this day'}
      </Link>
    </div>
  )
}

/** Phones: the month's taken ranges as a list under the bars. */
function BookedList({
  taken,
  themeId,
  days,
  today,
}: {
  taken: Taken[]
  themeId: string
  days: string[]
  today: string
}) {
  const booked = days
    .filter((d) => d >= today)
    .map((d) => [d, rangesOnDay(taken, themeId, d)] as const)
    .filter(([, ranges]) => ranges.length > 0)
  if (booked.length === 0) return null
  return (
    <div className="p-only stack" style={gap('8px')}>
      <div className="label">Booked this month</div>
      <div className="list small">
        {booked.map(([date, ranges]) => (
          <div key={date} className="row spread">
            <span className="mono">{formatDate(date, { withYear: false })}</span>
            <span className="row wrapr" style={gap('8px')}>
              {ranges.map((r, i) => (
                <span
                  key={i}
                  className={`slot ${r.kind === 'reserved' ? 'res' : 'enq'}`}
                  style={{ margin: 0 }}
                >
                  {rangeText(r.from, r.to)}
                </span>
              ))}
            </span>
          </div>
        ))}
      </div>
    </div>
  )
}
