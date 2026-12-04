import { useState } from 'react'
import { Sheet } from '../../../components/Sheet'
import { addDays, formatWhen, studioInstant } from '../../../lib/dates'
import { gap } from '../../../lib/style'
import { fromMinutes } from '../../enquiry/timeSlots'
import { createTimeBlock, deleteTimeBlock, type CalendarEvent, type ThemeRef } from './calendarApi'

// Block time and remove a block (spec 2.3 create_time_block). A block counts as reserved: the public calendar
// shows it taken and new enquiries for it are refused. It cannot cover time that is already reserved.

const NOTE_MAX = 200
const STEP_MINUTES = 30

/** 'HH:MM' on `date` as an instant; 24:00 is midnight at the start of the next day. */
function instantAt(date: string, time: string): string {
  return time === '24:00' ? studioInstant(addDays(date, 1), '00:00') : studioInstant(date, time)
}

interface BlockTimeProps {
  themes: ThemeRef[]
  date: string
  today: string
  opens: number
  closes: number
  onClose: () => void
  onDone: () => Promise<void>
}

export function BlockTimeSheet({
  themes,
  date,
  today,
  opens,
  closes,
  onClose,
  onDone,
}: BlockTimeProps) {
  const times = Array.from({ length: Math.floor((closes - opens) / STEP_MINUTES) + 1 }, (_, i) =>
    fromMinutes(opens + i * STEP_MINUTES),
  )
  const [chosen, setChosen] = useState<string[]>([])
  const [day, setDay] = useState(date)
  const [start, setStart] = useState(times[0])
  const [end, setEnd] = useState(times[times.length - 1])
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const isAll = chosen.length === themes.length

  const toggle = (id: string) =>
    setChosen((c) => (c.includes(id) ? c.filter((x) => x !== id) : [...c, id]))

  async function save() {
    if (chosen.length === 0) return setError('Pick at least one theme.')
    if (end <= start) return setError('The end must be after the start.')
    setBusy(true)
    setError(null)
    try {
      await createTimeBlock(chosen, instantAt(day, start), instantAt(day, end), note.trim())
      await onDone()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong.')
      setBusy(false)
    }
  }

  return (
    <Sheet
      label="Block time"
      heading={<span className="strong">Block time</span>}
      onClose={onClose}
    >
      <p className="small sec">
        Blocked time shows as taken on the public calendar and new enquiries for it are refused.
      </p>
      <fieldset className="stack" style={gap('6px')}>
        <legend className="label">Themes</legend>
        <label className="check">
          <input
            type="checkbox"
            checked={isAll}
            onChange={() => setChosen(isAll ? [] : themes.map((t) => t.id))}
          />
          <span className="strong">All themes</span>
        </label>
        {themes.map((t) => (
          <label key={t.id} className="check">
            <input type="checkbox" checked={chosen.includes(t.id)} onChange={() => toggle(t.id)} />
            <span>{t.title}</span>
          </label>
        ))}
      </fieldset>
      <div className="cols c2" style={{ gap: 12 }}>
        <label className="field" style={{ gridColumn: '1 / -1' }}>
          <span>Date</span>
          <input
            type="date"
            className="input"
            min={today}
            value={day}
            onChange={(e) => setDay(e.target.value)}
          />
        </label>
        <label className="field">
          <span>From</span>
          <select className="input" value={start} onChange={(e) => setStart(e.target.value)}>
            {times.slice(0, -1).map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>To</span>
          <select className="input" value={end} onChange={(e) => setEnd(e.target.value)}>
            {times.slice(1).map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
        </label>
        <label className="field" style={{ gridColumn: '1 / -1' }}>
          <span>Note (only admins see it)</span>
          <input
            className="input"
            maxLength={NOTE_MAX}
            value={note}
            placeholder="Maintenance, private shoot…"
            onChange={(e) => setNote(e.target.value)}
          />
        </label>
      </div>
      {error && (
        <p className="small bad-text" role="alert">
          {error}
        </p>
      )}
      <button type="button" className="btn block" disabled={busy} onClick={() => void save()}>
        {busy ? 'Blocking…' : 'Block this time'}
      </button>
    </Sheet>
  )
}

interface BlockDetailProps {
  block: CalendarEvent
  onClose: () => void
  onDone: () => Promise<void>
}

export function BlockDetailSheet({ block, onClose, onDone }: BlockDetailProps) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function remove() {
    setBusy(true)
    setError(null)
    try {
      await deleteTimeBlock(block.id)
      await onDone()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong.')
      setBusy(false)
    }
  }

  return (
    <Sheet
      label="Time block"
      heading={<span className="strong">Time block</span>}
      onClose={onClose}
    >
      <div className="small stack" style={gap('6px')}>
        <div className="num">{formatWhen(block.start, block.end)}</div>
        <div className="sec">{block.themes.map((t) => t.title).join(', ')}</div>
        {block.note && <div>{block.note}</div>}
      </div>
      {error && (
        <p className="small bad-text" role="alert">
          {error}
        </p>
      )}
      <button
        type="button"
        className="btn block danger"
        disabled={busy}
        onClick={() => void remove()}
      >
        {busy ? 'Removing…' : 'Remove the block'}
      </button>
      <p className="small muted">The time becomes free again on the public calendar.</p>
    </Sheet>
  )
}
