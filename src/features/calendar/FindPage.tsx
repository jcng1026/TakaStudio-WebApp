import { useQuery } from '@tanstack/react-query'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { Icon } from '../../components/Icon'
import { LoadState, PageShell } from '../../components/PageShell'
import { Photo } from '../../components/Photo'
import { addDays, formatDay, studioDate, studioInstant } from '../../lib/dates'
import { gap } from '../../lib/style'
import type { Theme } from '../catalog/api'
import { useThemes } from '../catalog/queries'
import { themesOnDate } from '../enquiry/draft'
import type { StudioSettings } from '../enquiry/enquiryApi'
import { toMinutes } from '../enquiry/timeSlots'
import { AVAILABILITY_STALE_MS, fetchAvailability, useStudioSettings } from './availabilityApi'
import {
  calendarThemes,
  dayState,
  freeRanges,
  isDate,
  rangesOnDay,
  rangeText,
  type DayRange,
  type Taken,
} from './month'

// The home page's date search (spec 1.5.5 home page): every theme open on that day with a bar of its taken
// time, what is still free, and a way to enquire for that day or see the theme's month.

export function FindPage() {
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
      <Find themes={calendarThemes(themes.data)} settings={settings.data} />
    </PageShell>
  )
}

function Find({ themes, settings }: { themes: Theme[]; settings: StudioSettings }) {
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const today = studioDate()
  const asked = params.get('date')
  const date = isDate(asked) && asked >= today ? asked : today
  const open = themesOnDate(themes, date)
  const availability = useQuery({
    queryKey: ['availability-day', date],
    queryFn: () =>
      fetchAvailability(
        null,
        studioInstant(date, '00:00'),
        studioInstant(addDays(date, 1), '00:00'),
      ),
    staleTime: AVAILABILITY_STALE_MS,
  })
  const opens = toMinutes(settings.opens_at)
  const closes = toMinutes(settings.closes_at)
  const taken: Taken[] = availability.data ?? []
  const rows = open.map((t) => {
    const ranges = rangesOnDay(taken, t.id, date)
    return { theme: t, ranges, state: dayState(ranges, opens, closes) }
  })
  const freeCount = rows.filter((r) => r.state !== 'full').length
  const month = date.slice(0, 7)

  return (
    <section className="wrap stack" style={{ ...gap('20px'), paddingTop: 16, paddingBottom: 40 }}>
      <form
        className="panel tight row spread wrapr"
        style={gap('12px')}
        onSubmit={(e) => e.preventDefault()}
      >
        <label className="row small" style={gap('8px')}>
          <Icon name="calendar" size={16} />
          <span className="sr-only">Date</span>
          <input
            type="date"
            className="input"
            min={today}
            value={date}
            onChange={(e) =>
              isDate(e.target.value) && navigate(`/find?date=${e.target.value}`, { replace: true })
            }
          />
        </label>
        <Link className="link small" to={`/calendar?month=${month}`}>
          Open the full calendar
        </Link>
      </form>
      <div className="stack" style={gap('6px')}>
        <h1 className="display h2">
          {availability.isPending
            ? formatDay(studioInstant(date, '12:00'))
            : freeCount === 0
              ? 'Every theme is taken that day'
              : `${freeCount} theme${freeCount === 1 ? ' is' : 's are'} free on ${formatDay(studioInstant(date, '12:00'))}`}
        </h1>
        <p className="sec small">Times are Malaysia time. Pick a theme to enquire for that day.</p>
      </div>
      {availability.isError && (
        <p className="small bad-text" role="alert">
          Free times could not load. Try again in a moment.
        </p>
      )}
      <div>
        {rows.length === 0 && <p className="sec">No themes are open on this day.</p>}
        {rows.map(({ theme, ranges, state }) => (
          <ResultRow
            key={theme.id}
            theme={theme}
            date={date}
            ranges={ranges}
            isTaken={state === 'full'}
            opens={opens}
            closes={closes}
          />
        ))}
      </div>
    </section>
  )
}

function ResultRow({
  theme,
  date,
  ranges,
  isTaken,
  opens,
  closes,
}: {
  theme: Theme
  date: string
  ranges: DayRange[]
  isTaken: boolean
  opens: number
  closes: number
}) {
  const span = closes - opens
  const free = freeRanges(ranges, opens, closes)
  const enquired = ranges.filter((r) => r.kind === 'enquired')
  const line = isTaken
    ? 'Taken all day'
    : free.length === 1 && free[0][0] === opens && free[0][1] === closes
      ? 'Free all day'
      : `Free ${free.map(([a, b]) => rangeText(a, b)).join(' and ')}`
  return (
    <div className={`res-row ${isTaken ? 'taken' : ''}`}>
      <Photo path={theme.theme_photos[0]?.storage_path} className="sq" />
      <div className="stack" style={{ ...gap('8px'), minWidth: 0 }}>
        <Link className="strong" to={`/themes/${theme.slug}`}>
          {theme.title}
        </Link>
        <div className="bar wbar" aria-hidden="true">
          {ranges.map((r, i) => (
            <i
              key={i}
              className={r.kind === 'reserved' ? 'res' : 'enq'}
              style={{
                left: `${((Math.max(r.from, opens) - opens) / span) * 100}%`,
                width: `${((Math.min(r.to, closes) - Math.max(r.from, opens)) / span) * 100}%`,
              }}
            />
          ))}
        </div>
        <div className="small">
          <span className={`status ${isTaken ? 'st-bad' : enquired.length ? 'st-warn' : 'st-ok'}`}>
            {line}
          </span>
        </div>
        {enquired.length > 0 && !isTaken && (
          <div className="small muted">
            {enquired.map((r) => rangeText(r.from, r.to)).join(', ')}{' '}
            {enquired.length === 1 ? 'has an enquiry' : 'have enquiries'} waiting; you can still
            ask.
          </div>
        )}
      </div>
      {isTaken ? (
        <Link className="btn sm ghost pick" to={`/calendar?theme=${theme.slug}&date=${date}`}>
          Other days
        </Link>
      ) : (
        <Link className="btn sm pick" to={`/calendar?theme=${theme.slug}&date=${date}`}>
          Pick a time
        </Link>
      )}
    </div>
  )
}
