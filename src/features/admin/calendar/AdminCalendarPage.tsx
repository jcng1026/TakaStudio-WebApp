import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { Icon } from '../../../components/Icon'
import { LoadState } from '../../../components/PageShell'
import {
  addDays,
  formatDate,
  formatDay,
  formatTime,
  studioDate,
  studioInstant,
} from '../../../lib/dates'
import { gap } from '../../../lib/style'
import { useStudioSettings } from '../../calendar/availabilityApi'
import { isDate } from '../../calendar/month'
import { toMinutes } from '../../enquiry/timeSlots'
import { AdminTopBar } from '../AdminLayout'
import { BlockDetailSheet, BlockTimeSheet } from './BlockSheets'
import {
  fetchCalendar,
  fetchCalendarThemes,
  type CalendarEvent,
  type ThemeRef,
} from './calendarApi'
import { layoutDay, weekDays, weekRange, weekStart, type Placed } from './week'

// The admin calendar (spec 1.5.5 "Phase 4 implementation decisions"): one week of enquiries and time blocks by theme, coloured
// by stage, with collisions outlined. A week grid on desktop and a day list on phones. Enquiries open their
// review page; blocks open a sheet to remove them.

const HOUR_PX = 40
const WEEKDAY = new Intl.DateTimeFormat('en-GB', { weekday: 'short', timeZone: 'UTC' })
const weekdayOf = (date: string) => WEEKDAY.format(new Date(`${date}T00:00:00Z`))
const dayOfMonth = (date: string) => String(Number(date.slice(8)))

const LEGEND: { label: string; style: React.CSSProperties }[] = [
  { label: 'Reserved', style: { background: 'var(--ok)' } },
  { label: 'Approved, awaiting payment', style: { background: 'var(--info)' } },
  { label: 'Pending', style: { background: 'var(--warn)' } },
  { label: 'Blocked', style: { background: 'var(--s3)' } },
  { label: 'Collision', style: { boxShadow: 'inset 0 0 0 1px var(--bad)' } },
]

const TONE_COLOUR: Record<CalendarEvent['tone'], string> = {
  res: 'var(--ok)',
  apr: 'var(--info)',
  enq: 'var(--warn)',
  blk: 'var(--muted)',
}

type SheetState = { kind: 'new' } | { kind: 'block'; block: CalendarEvent } | null

export function AdminCalendarPage() {
  const [params, setParams] = useSearchParams()
  const queryClient = useQueryClient()
  const today = studioDate()
  const asked = params.get('day')
  const day = isDate(asked) ? asked : today
  const monday = weekStart(day)
  const themeId = params.get('theme')
  const range = weekRange(monday)
  const events = useQuery({
    queryKey: ['admin', 'calendar', monday],
    queryFn: () => fetchCalendar(range.from, range.to),
  })
  const themes = useQuery({ queryKey: ['admin', 'calendar-themes'], queryFn: fetchCalendarThemes })
  const settings = useStudioSettings()
  const [sheet, setSheet] = useState<SheetState>(null)

  const set = (change: Record<string, string | null>) => {
    const next = new URLSearchParams(params)
    for (const [k, v] of Object.entries(change)) {
      if (v === null) next.delete(k)
      else next.set(k, v)
    }
    setParams(next, { replace: true })
  }
  async function done() {
    setSheet(null)
    await queryClient.invalidateQueries({ queryKey: ['admin', 'calendar'] })
    await queryClient.invalidateQueries({ queryKey: ['admin', 'enquiries'] })
  }

  if (!events.data || !themes.data || !settings.data)
    return (
      <>
        <AdminTopBar title="Calendar" />
        <LoadState isError={events.isError || themes.isError || settings.isError} />
      </>
    )

  const shown = themeId
    ? events.data.filter((e) => e.themes.some((t) => t.id === themeId))
    : events.data
  const opens = toMinutes(settings.data.opens_at)
  const closes = toMinutes(settings.data.closes_at)
  const days = weekDays(monday)

  return (
    <>
      <AdminTopBar title="Calendar" />
      <div className="abody stack" style={gap('14px')}>
        <div className="row spread wrapr" style={gap('12px')}>
          <div className="row" style={gap('4px')}>
            <button
              type="button"
              className="iconbtn"
              aria-label="Previous week"
              onClick={() => set({ day: addDays(monday, -7) })}
            >
              <Icon name="chevronL" />
            </button>
            <span className="strong num">
              {formatDate(monday, { withYear: false })} –{' '}
              {formatDate(addDays(monday, 6), { withYear: false })}
            </span>
            <button
              type="button"
              className="iconbtn"
              aria-label="Next week"
              onClick={() => set({ day: addDays(monday, 7) })}
            >
              <Icon name="chevronR" />
            </button>
            {day !== today && (
              <button
                type="button"
                className="chip"
                style={{ marginLeft: 8 }}
                onClick={() => set({ day: null })}
              >
                Today
              </button>
            )}
          </div>
          <button type="button" className="btn sm quiet" onClick={() => setSheet({ kind: 'new' })}>
            <Icon name="ban" size={16} /> Block time
          </button>
        </div>
        <ThemeChips themes={themes.data} themeId={themeId} onPick={(id) => set({ theme: id })} />
        <div className="legend">
          {LEGEND.map((l) => (
            <span key={l.label}>
              <i style={l.style} />
              {l.label}
            </span>
          ))}
        </div>
        {events.isFetching && <span className="sr-only">Loading…</span>}
        <div className="panel flush d-only">
          <WeekGrid
            days={days}
            today={today}
            events={shown}
            opens={opens}
            closes={closes}
            onBlock={(block) => setSheet({ kind: 'block', block })}
          />
        </div>
        <DayList
          days={days}
          day={day}
          events={shown}
          onDay={(d) => set({ day: d })}
          onBlock={(block) => setSheet({ kind: 'block', block })}
        />
      </div>
      {sheet?.kind === 'new' && (
        <BlockTimeSheet
          themes={themes.data}
          date={day < today ? today : day}
          today={today}
          opens={opens}
          closes={closes}
          onClose={() => setSheet(null)}
          onDone={done}
        />
      )}
      {sheet?.kind === 'block' && (
        <BlockDetailSheet block={sheet.block} onClose={() => setSheet(null)} onDone={done} />
      )}
    </>
  )
}

function ThemeChips({
  themes,
  themeId,
  onPick,
}: {
  themes: ThemeRef[]
  themeId: string | null
  onPick: (id: string | null) => void
}) {
  return (
    <div className="chips" role="group" aria-label="Theme">
      <button
        type="button"
        className={`chip ${themeId ? '' : 'on'}`}
        aria-pressed={!themeId}
        onClick={() => onPick(null)}
      >
        All themes
      </button>
      {themes.map((t) => (
        <button
          key={t.id}
          type="button"
          className={`chip ${themeId === t.id ? 'on' : ''}`}
          aria-pressed={themeId === t.id}
          onClick={() => onPick(t.id)}
        >
          {t.title}
        </button>
      ))}
    </div>
  )
}

const themeLine = (e: CalendarEvent) => e.themes.map((t) => t.title).join(', ')
const timeLine = (e: CalendarEvent) => `${formatTime(e.start)}–${formatTime(e.end)}`

function EventBox({
  event,
  style,
  onBlock,
}: {
  event: CalendarEvent
  style: React.CSSProperties
  onBlock: (block: CalendarEvent) => void
}) {
  const className = `ev ${event.tone} ${event.isClash ? 'clash' : ''}`.trim()
  const body = (
    <>
      <span className="strong">{event.title}</span> · {themeLine(event)}
      <br />
      <span className="mono" style={{ fontSize: 10, opacity: 0.7 }}>
        {timeLine(event)}
      </span>
    </>
  )
  if (event.kind === 'block')
    return (
      <button type="button" className={className} style={style} onClick={() => onBlock(event)}>
        {body}
      </button>
    )
  return (
    <Link className={className} style={style} to={`/admin/enquiries/${event.id}`}>
      {body}
    </Link>
  )
}

interface WeekGridProps {
  days: string[]
  today: string
  events: CalendarEvent[]
  opens: number
  closes: number
  onBlock: (block: CalendarEvent) => void
}

function WeekGrid({ days, today, events, opens, closes, onBlock }: WeekGridProps) {
  const first = Math.floor(opens / 60)
  const last = Math.ceil(closes / 60)
  const hours = Array.from({ length: Math.max(1, last - first) }, (_, i) => first + i)
  const placed = new Map(days.map((d) => [d, layoutDay(events, d)]))
  return (
    <div className="week">
      <div className="hd" />
      {days.map((d) => (
        <div key={d} className={`hd ${d === today ? 'today' : ''}`}>
          {weekdayOf(d)}
          <br />
          {dayOfMonth(d)}
        </div>
      ))}
      {hours.map((h) => (
        <HourRow
          key={h}
          hour={h}
          days={days}
          placed={placed}
          first={first}
          last={last}
          onBlock={onBlock}
        />
      ))}
    </div>
  )
}

function HourRow({
  hour,
  days,
  placed,
  first,
  last,
  onBlock,
}: {
  hour: number
  days: string[]
  placed: Map<string, Placed<CalendarEvent>[]>
  first: number
  last: number
  onBlock: (block: CalendarEvent) => void
}) {
  return (
    <>
      <div className="tm">{String(hour).padStart(2, '0')}:00</div>
      {days.map((d) => (
        <div key={d}>
          {(placed.get(d) ?? [])
            .filter((p) => Math.max(Math.floor(p.from / 60), first) === hour)
            .map((p) => {
              // Time outside the grid's hours is drawn at its edge.
              const from = Math.max(p.from, first * 60)
              const to = Math.min(p.to, last * 60)
              return (
                <EventBox
                  key={p.item.id}
                  event={p.item}
                  onBlock={onBlock}
                  style={{
                    top: ((from - hour * 60) / 60) * HOUR_PX + 2,
                    height: Math.max(((to - from) / 60) * HOUR_PX - 4, 18),
                    left: `calc(${(p.lane / p.lanes) * 100}% + 2px)`,
                    width: `calc(${100 / p.lanes}% - 4px)`,
                    right: 'auto',
                  }}
                />
              )
            })}
        </div>
      ))}
    </>
  )
}

function DayList({
  days,
  day,
  events,
  onDay,
  onBlock,
}: {
  days: string[]
  day: string
  events: CalendarEvent[]
  onDay: (day: string) => void
  onBlock: (block: CalendarEvent) => void
}) {
  const list = layoutDay(events, day).map((p) => p.item)
  return (
    <div className="p-only stack" style={gap('10px')}>
      <div className="row" style={{ ...gap('6px'), overflowX: 'auto' }}>
        {days.map((d) => (
          <button
            key={d}
            type="button"
            className={`chip ${d === day ? 'on' : ''}`}
            aria-pressed={d === day}
            style={{ textAlign: 'center', minWidth: 46 }}
            onClick={() => onDay(d)}
          >
            {weekdayOf(d)}
            <br />
            <b className="num">{dayOfMonth(d)}</b>
          </button>
        ))}
      </div>
      <div className="label">{formatDay(studioInstant(day, '12:00'))}</div>
      {list.length === 0 && <p className="small sec">Nothing booked or blocked.</p>}
      {list.map((e) => {
        const style = {
          ...gap('12px'),
          textDecoration: 'none',
          borderLeft: `3px solid ${TONE_COLOUR[e.tone]}`,
          ...(e.isClash ? { boxShadow: 'inset 0 0 0 1px var(--bad)' } : {}),
        }
        const body = (
          <>
            <div className="grow">
              <div className="strong">{e.title}</div>
              <div className="small sec">{e.note || themeLine(e)}</div>
            </div>
            <div className="mono">{timeLine(e)}</div>
          </>
        )
        return e.kind === 'block' ? (
          <button
            key={e.id}
            type="button"
            className="panel tight row"
            style={{ ...style, textAlign: 'left', font: 'inherit', color: 'inherit' }}
            onClick={() => onBlock(e)}
          >
            {body}
          </button>
        ) : (
          <Link
            key={e.id}
            className="panel tight row"
            style={style}
            to={`/admin/enquiries/${e.id}`}
          >
            {body}
          </Link>
        )
      })}
    </div>
  )
}
