import { Icon } from '../../components/Icon'
import { Photo } from '../../components/Photo'
import { StatusDot } from '../../components/StatusDot'
import { formatTime } from '../../lib/dates'
import { gap } from '../../lib/style'
import type { Package, Theme } from '../catalog/api'
import type { ThemeCheck } from './enquiryApi'

// Section 03 of the form: theme choice with collision states (AC-05). A theme reserved for the whole time
// is locked; a partly reserved one needs the customer's confirmation (Basic: locked, any overlap blocks);
// enquired themes can always be chosen.

interface ThemePickerProps {
  pkg: Package
  themes: Theme[]
  checks: Map<string, ThemeCheck> | undefined
  selected: string[]
  acknowledged: string[]
  onToggle: (id: string) => void
  onAcknowledge: (id: string, accepted: boolean) => void
}

const rangesText = (check: ThemeCheck) =>
  check.free_ranges.map((r) => `${formatTime(r.start)}–${formatTime(r.end)}`).join(' and ')

function stateText(check: ThemeCheck | undefined, basic: boolean): string {
  if (!check) return 'Choose a date and time to see if it is free'
  switch (check.state) {
    case 'free':
      return 'Free for your whole time'
    case 'enquired':
      return `Free · ${check.enquiry_count} other enquir${check.enquiry_count === 1 ? 'y' : 'ies'} for this time`
    case 'partial':
      return basic ? 'Reserved for part of your time' : 'Partly reserved'
    case 'reserved':
      return 'Reserved for your whole time'
    case 'closed':
      return 'Not open on this date'
  }
}

export function ThemePicker(props: ThemePickerProps) {
  const { pkg, themes, checks } = props
  if (themes.length === 0)
    return <p className="small sec">Choose a date to see the themes open that day.</p>

  if (pkg.theme_count === null) {
    const unavailable = themes.filter((t) => {
      const state = checks?.get(t.id)?.state
      return state === 'reserved' || state === 'partial'
    })
    return (
      <div className="stack" style={gap('8px')}>
        <p className="small sec">Full Studio includes every theme open that day.</p>
        {unavailable.length > 0 && (
          <div className="note-box warn" role="status">
            <Icon name="alert" />
            <div className="small">
              <div className="strong">Not available for your time</div>
              <div className="sec">
                {unavailable.map((t) => t.title).join(', ')}{' '}
                {unavailable.length === 1 ? 'is' : 'are'} reserved for some or all of it, so{' '}
                {unavailable.length === 1 ? 'it is' : 'they are'} not included.
              </div>
            </div>
          </div>
        )}
      </div>
    )
  }

  const atLimit = props.selected.length >= pkg.theme_count
  return (
    <div className="stack" style={gap('8px')}>
      {themes.map((t) => (
        <ThemeOption key={t.id} theme={t} atLimit={atLimit} {...props} />
      ))}
    </div>
  )
}

function ThemeOption({
  theme,
  atLimit,
  pkg,
  checks,
  selected,
  acknowledged,
  onToggle,
  onAcknowledge,
}: ThemePickerProps & { theme: Theme; atLimit: boolean }) {
  const check = checks?.get(theme.id)
  const basic = pkg.theme_count === 1
  const isOn = selected.includes(theme.id)
  const locked =
    check?.state === 'reserved' ||
    check?.state === 'closed' ||
    (basic && check?.state === 'partial')
  const disabled = locked || (!isOn && atLimit && !basic)
  const needsAck = isOn && !basic && check?.state === 'partial'
  const cover = theme.theme_photos[0]

  return (
    <div
      className={`opt ${isOn ? 'on' : ''} ${locked ? 'dis' : ''}`}
      style={{ flexDirection: 'column', alignItems: 'stretch' }}
    >
      <label className="row" style={gap('12px')}>
        <input
          type={basic ? 'radio' : 'checkbox'}
          name="theme"
          className="sr-only"
          checked={isOn}
          disabled={disabled}
          onChange={() => onToggle(theme.id)}
        />
        {locked ? (
          <span className="sec">
            <Icon name="lock" size={18} />
          </span>
        ) : (
          <span className={`${basic ? 'radio' : 'box'} ${isOn ? 'on' : ''}`} aria-hidden="true">
            {isOn && !basic && <Icon name="check" size={14} />}
          </span>
        )}
        <Photo path={cover?.storage_path} focal={cover?.focal_point} className="thumb48" />
        <div className="small grow">
          <div className="strong">{theme.title}</div>
          <div className="sec">
            {check?.state === 'partial' && !basic ? (
              <StatusDot tone="st-warn" text="Partly reserved" />
            ) : (
              stateText(check, basic)
            )}
          </div>
        </div>
      </label>
      {needsAck && check && (
        <div className="note-box" style={{ marginTop: 4 }}>
          <div className="small stack" style={gap('8px')}>
            <div>
              {theme.title} is reserved for part of your time. It&apos;s free {rangesText(check)}.
            </div>
            {acknowledged.includes(theme.id) ? (
              <div className="row" style={gap('6px')}>
                <Icon name="check" size={14} /> You&apos;re aware. You&apos;ll use it only while
                it&apos;s free.
              </div>
            ) : (
              <div className="row wrapr" style={gap('8px')}>
                <button
                  type="button"
                  className="btn sm quiet"
                  onClick={() => onAcknowledge(theme.id, true)}
                >
                  Yes, I&apos;m aware
                </button>
                <button
                  type="button"
                  className="btn sm ghost"
                  onClick={() => onAcknowledge(theme.id, false)}
                >
                  I&apos;ll pick another theme
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
