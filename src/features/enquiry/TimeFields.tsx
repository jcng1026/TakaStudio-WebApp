import { gap } from '../../lib/style'
import type { Package } from '../catalog/api'
import type { EnquiryDraft } from './draft'
import type { StudioSettings } from './enquiryApi'
import {
  durationHours,
  durationLabel,
  endOptions,
  fromMinutes,
  minimumHours,
  startOptions,
  toMinutes,
} from './timeSlots'

// Section 02: date, start and end on the 30-minute grid inside opening hours.

interface TimeFieldsProps {
  draft: EnquiryDraft
  pkg: Package
  settings: StudioSettings
  today: string
  onChange: (change: Partial<EnquiryDraft>) => void
}

export function TimeFields({ draft, pkg, settings, today, onChange }: TimeFieldsProps) {
  const opens = fromMinutes(toMinutes(settings.opens_at))
  const closes = fromMinutes(toMinutes(settings.closes_at))
  const minHours = minimumHours(pkg.duration_hours)
  const starts = startOptions(opens, closes, minHours)
  const ends = draft.start ? endOptions(draft.start, closes, minHours) : []
  const end = ends.includes(draft.end) ? draft.end : ''

  return (
    <div className="cols c3" style={gap('12px')}>
      <label className="field">
        <span>Date</span>
        <div className="input">
          <input
            type="date"
            min={today}
            value={draft.date}
            onChange={(e) => onChange({ date: e.target.value })}
          />
        </div>
      </label>
      <label className="field">
        <span>Start</span>
        <div className="input">
          <select
            aria-label="Start time"
            value={draft.start}
            onChange={(e) => {
              const start = e.target.value
              const valid = endOptions(start, closes, minHours)
              onChange({ start, end: valid.includes(draft.end) ? draft.end : (valid[0] ?? '') })
            }}
          >
            <option value="">Choose</option>
            {starts.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </div>
      </label>
      <label className="field">
        <span>End</span>
        <div className="input">
          <select
            aria-label="End time"
            value={end}
            disabled={!draft.start}
            onChange={(e) => onChange({ end: e.target.value })}
          >
            <option value="">Choose</option>
            {ends.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </div>
        {draft.start && end && (
          <small>
            {durationLabel(durationHours(draft.start, end), pkg.name, pkg.duration_hours)}
          </small>
        )}
      </label>
    </div>
  )
}
