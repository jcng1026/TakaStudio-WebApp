import { Icon, type IconName } from '../../../components/Icon'
import { gap } from '../../../lib/style'
import type { Package } from '../api'
import { durationText, formatRinggit } from '../pricing'

export function PackagesSection({ packages }: { packages: Package[] }) {
  const extraPerson = packages[0]?.extra_person_price
  return (
    <section className="wrap section" id="packages" aria-labelledby="packages-heading">
      <h2 className="display h2" id="packages-heading" style={{ marginBottom: 8 }}>
        Packages
      </h2>
      <p className="sec small" style={{ marginBottom: 16 }}>
        Prices cover the whole group. Head counts include photographers, models and helpers. The
        fitting room is included.
      </p>
      <div className="cols c4">
        {packages.map((p) => (
          <div key={p.id} className="panel stack" style={gap('12px')}>
            <div className="row spread">
              <div className="strong">{p.name}</div>
              <span className="mono muted">{durationText(p.duration_hours)}</span>
            </div>
            <div className="row small sec" style={gap('14px')}>
              <span className="row" style={gap('6px')}>
                <Icon name="users" size={16} />
                {p.included_people} people
              </span>
              <span className="row" style={gap('6px')}>
                <Icon name="image" size={16} />
                {p.theme_count
                  ? `${p.theme_count} ${p.theme_count === 1 ? 'theme' : 'themes'}`
                  : 'All themes'}
              </span>
            </div>
            <div className="divider" />
            <div className="pc2">
              <PriceCell
                label="Adult"
                amount={p.adult_price}
                extra={p.duration_hours ? null : p.adult_extra_hour}
              />
              <PriceCell
                label="Student"
                amount={p.student_price}
                extra={p.duration_hours ? null : p.student_extra_hour}
              />
            </div>
          </div>
        ))}
      </div>
      <p className="small sec" style={{ marginTop: 12 }}>
        {extraPerson != null && `Extra people ${formatRinggit(extraPerson)} each. `}Mixed adult and
        student groups pay one blended price. Some limited-time themes have their own prices.
      </p>
    </section>
  )
}

export function PriceCell({
  label,
  amount,
  extra,
}: {
  label: string
  amount: number
  extra: number | null
}) {
  return (
    <div>
      <div className="label">{label}</div>
      <div className="num" style={{ fontSize: 22 }}>
        {formatRinggit(amount)}
      </div>
      {extra != null && <div className="mono muted">first hour, then {formatRinggit(extra)}/h</div>}
    </div>
  )
}

const STEPS: [IconName, string, string][] = [
  ['calendar', 'Pick a theme and time', 'Free and taken times are on the calendar.'],
  [
    'send',
    'Send an enquiry',
    'Tell us who is coming and any special requests. You get a private status link.',
  ],
  ['receipt', 'Pay after approval', 'We review it. Pay in full by DuitNow QR within 2 days.'],
  [
    'pin',
    'Get the address',
    'Once paid, your booking is reserved and the address appears on your status page.',
  ],
]

export function HowSection() {
  return (
    <section className="wrap section" id="how" aria-labelledby="how-heading">
      <h2 className="display h2" id="how-heading" style={{ marginBottom: 16 }}>
        How booking works
      </h2>
      <ol className="cols c4" style={{ listStyle: 'none' }}>
        {STEPS.map(([icon, title, text], i) => (
          <li key={title} className="stack" style={gap('8px')}>
            <div className="row" style={gap('10px')}>
              <span className="mono ink">0{i + 1}</span>
              <span className="sec">
                <Icon name={icon} />
              </span>
            </div>
            <div className="strong">{title}</div>
            <p className="small sec">{text}</p>
          </li>
        ))}
      </ol>
    </section>
  )
}
