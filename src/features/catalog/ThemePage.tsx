import { useState } from 'react'
import { Link, useParams } from 'react-router'
import { Icon, type IconName } from '../../components/Icon'
import { LoadState, PageShell } from '../../components/PageShell'
import { Photo } from '../../components/Photo'
import { StatusDot } from '../../components/StatusDot'
import { formatDate } from '../../lib/dates'
import { STUDIO } from '../../lib/studio'
import { gap } from '../../lib/style'
import { NotFoundPage } from '../not-found/NotFoundPage'
import type { Theme } from './api'
import { durationText, formatRinggit, startingPrice } from './pricing'
import { useTheme } from './queries'
import { availabilityText, isBookable, setNumber, statusLabel } from './themeStatus'

export function ThemePage() {
  const { slug = '' } = useParams()
  const theme = useTheme(slug)

  if (theme.isSuccess && theme.data === null) return <NotFoundPage />
  if (!theme.data) {
    return (
      <PageShell>
        <LoadState isError={theme.isError} />
      </PageShell>
    )
  }
  return (
    <PageShell>
      <ThemeDetail theme={theme.data} />
    </PageShell>
  )
}

function ThemeDetail({ theme }: { theme: Theme }) {
  const ended = theme.status === 'expired'
  const from = startingPrice(theme.prices)
  return (
    <>
      <div className="wrap d-only" style={{ paddingTop: 8 }}>
        <span className="mono muted">
          <Link to="/#themes">Themes</Link> / {theme.title}
        </span>
      </div>
      <section className="detail">
        <Gallery theme={theme} ended={ended} />
        <div className="info stack" style={gap('20px')}>
          {ended && (
            <div className="note-box warn" role="note">
              <Icon name="alert" />
              <div>
                <div className="strong">
                  This theme ended
                  {theme.available_to ? ` on ${formatDate(theme.available_to)}` : ''}
                </div>
                <div className="sec small">
                  You can still look around, but it can't be booked. See the themes that are open
                  now.
                </div>
              </div>
            </div>
          )}
          <div className="stack" style={gap('10px')}>
            <div className="label">
              Set {setNumber(theme.set_no)} · <StatusDot {...statusLabel(theme)} />
            </div>
            <h1 className="display h1">{theme.title}</h1>
            {theme.description && <p className="sec">{theme.description}</p>}
            {theme.tags.length > 0 && (
              <div className="row wrapr" style={gap('8px')}>
                {theme.tags.map((t) => (
                  <span key={t} className="tag">
                    {t}
                  </span>
                ))}
              </div>
            )}
          </div>
          <div className="cols c2" style={{ gap: 20 }}>
            {theme.props.length > 0 && (
              <div className="stack" style={gap('8px')}>
                <div className="label">Props in the set</div>
                <ul className="small" style={{ listStyle: 'none' }}>
                  {theme.props.map((p) => (
                    <li key={p} className="row" style={{ ...gap('8px'), padding: '3px 0' }}>
                      <span className="ink">
                        <Icon name="check" size={16} />
                      </span>
                      {p}
                    </li>
                  ))}
                </ul>
              </div>
            )}
            <div className="stack" style={gap('8px')}>
              <div className="label">Good to know</div>
              <div className="small stack" style={gap('6px')}>
                <Fact icon="clock">{STUDIO.hours}</Fact>
                <Fact icon="calendar">{availabilityText(theme)}</Fact>
                <Fact icon="users">Fitting room included</Fact>
                <Fact icon="lock">Bring your own lights</Fact>
              </div>
            </div>
          </div>
          <PriceTable theme={theme} />
          <div className="row d-only" style={{ ...gap('16px'), display: 'flex' }}>
            <BookingAction theme={theme} />
          </div>
        </div>
      </section>
      <div className="sticky-cta p-only">
        {isBookable(theme.status) && from ? (
          <>
            <div className="grow">
              <div className="mono muted">From</div>
              <div className="num strong">
                {formatRinggit(from.adult)}
                {from.duration_hours ? '' : ' first hour'}
              </div>
            </div>
            <BookingAction theme={theme} compact />
          </>
        ) : (
          <BookingAction theme={theme} compact />
        )}
      </div>
    </>
  )
}

function PriceTable({ theme }: { theme: Theme }) {
  return (
    <div className="panel tight">
      <table className="table small">
        <thead>
          <tr>
            <th>Package</th>
            <th className="r">Adult</th>
            <th className="r">Student</th>
          </tr>
        </thead>
        <tbody>
          {theme.prices.map((p) => (
            <tr key={p.package_id}>
              <td>
                {p.name} <span className="mono muted">· {durationText(p.duration_hours)}</span>
              </td>
              <td className="r num">
                {formatRinggit(p.adult)}
                {p.duration_hours == null && p.adult_extra_hour != null && (
                  <div className="mono muted">then {formatRinggit(p.adult_extra_hour)}/h</div>
                )}
              </td>
              <td className="r num">
                {formatRinggit(p.student)}
                {p.duration_hours == null && p.student_extra_hour != null && (
                  <div className="mono muted">then {formatRinggit(p.student_extra_hour)}/h</div>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function Fact({ icon, children }: { icon: IconName; children: React.ReactNode }) {
  return (
    <div className="row" style={gap('8px')}>
      <span className="sec">
        <Icon name={icon} size={16} />
      </span>
      {children}
    </div>
  )
}

/** Bookable themes link to the enquiry form with the theme pre-selected. */
function BookingAction({ theme, compact = false }: { theme: Theme; compact?: boolean }) {
  if (theme.status === 'upcoming') {
    return (
      <span className={`btn dis ${compact ? 'block' : ''}`}>
        <Icon name="calendar" size={16} />
        {theme.available_from ? `Opens ${formatDate(theme.available_from)}` : 'Opening soon'}
      </span>
    )
  }
  if (!isBookable(theme.status)) {
    return (
      <>
        <span className={`btn dis ${compact ? 'block' : ''}`}>
          <Icon name="lock" size={16} /> Booking closed
        </span>
        {!compact && (
          <Link className="link" to="/#themes">
            See open themes
          </Link>
        )}
      </>
    )
  }
  return (
    <>
      <Link className={`btn ${compact ? 'block' : ''}`} to={`/enquire?theme=${theme.slug}`}>
        Enquire
      </Link>
      {!compact && (
        <Link className="link" to={`/calendar?theme=${theme.slug}`}>
          See free times
        </Link>
      )}
    </>
  )
}

function Gallery({ theme, ended }: { theme: Theme; ended: boolean }) {
  const [shown, setShown] = useState(0)
  const photos = theme.theme_photos
  const main = photos[shown] ?? photos[0]
  return (
    <div className="gallery">
      <Photo
        path={main?.storage_path}
        focal={main?.focal_point}
        alt={main?.alt || theme.title}
        width={main?.width}
        height={main?.height}
        className={`main ${ended ? 'ended' : ''}`}
        eager
      >
        {photos.length > 1 && (
          <div className="p-only" style={{ position: 'absolute', left: 0, right: 0, bottom: 14 }}>
            <div className="dots">
              {photos.map((p, i) => (
                <button
                  key={p.id}
                  type="button"
                  className={i === shown ? 'on' : ''}
                  aria-label={`Photo ${i + 1} of ${photos.length}`}
                  aria-current={i === shown}
                  onClick={() => setShown(i)}
                />
              ))}
            </div>
          </div>
        )}
      </Photo>
      {photos.length > 1 && (
        // Every photo has a thumbnail (up to 10); the shown one is marked, not hidden.
        <div className="gthumbs d-only">
          {photos.map((p, i) => (
            <button
              key={p.id}
              type="button"
              className={`thumb-btn ${i === shown ? 'on' : ''}`}
              onClick={() => setShown(i)}
              aria-label={`Show photo ${i + 1} of ${photos.length}`}
              aria-current={i === shown}
            >
              <Photo path={p.storage_path} focal={p.focal_point} className={ended ? 'ended' : ''} />
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
