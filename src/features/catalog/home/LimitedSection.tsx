import { Link } from 'react-router'
import { Icon } from '../../../components/Icon'
import { Photo } from '../../../components/Photo'
import { formatDate } from '../../../lib/dates'
import { gap } from '../../../lib/style'
import type { Theme } from '../api'
import { formatRinggit, startingPrice } from '../pricing'
import { runLeft, runText } from '../themeStatus'

const byDate = (key: 'available_from' | 'available_to', dir: 1 | -1) => (a: Theme, b: Theme) =>
  (a[key] ?? '') < (b[key] ?? '') ? -dir : dir

/** Limited-time themes: the running ones (soonest to end first), the next to open, the latest ended. */
export function LimitedSection({ themes }: { themes: Theme[] }) {
  const running = themes.filter((t) => t.status === 'limited').sort(byDate('available_to', 1))
  const nextOpening = themes
    .filter((t) => t.status === 'upcoming')
    .sort(byDate('available_from', 1))
    .slice(0, 1)
  const latestEnded = themes
    .filter((t) => t.status === 'expired' && t.available_to)
    .sort(byDate('available_to', -1))
    .slice(0, 1)
  const tiles = [...running, ...nextOpening, ...latestEnded].slice(0, 3)
  if (!tiles.length) return null

  return (
    <section className="wrap section" aria-labelledby="limited-heading">
      <div className="row spread wrapr" style={{ marginBottom: 16, ...gap('8px') }}>
        <h2 className="display h2" id="limited-heading">
          Limited-time themes
        </h2>
        <span className="small muted">Here for a short run, then gone</span>
      </div>
      <div className="limited">
        {tiles.map((t, i) => (
          <LimitedTile key={t.id} theme={t} big={i === 0 && t.status === 'limited'} />
        ))}
      </div>
    </section>
  )
}

function LimitedTile({ theme, big }: { theme: Theme; big: boolean }) {
  const cover = theme.theme_photos[0]
  const left = runLeft(theme)
  const from = startingPrice(theme.prices)
  return (
    <Link className={`ltile ${big ? 'big' : ''}`} to={`/themes/${theme.slug}`}>
      {cover ? (
        <Photo
          path={cover.storage_path}
          focal={cover.focal_point}
          alt={cover.alt || theme.title}
          width={cover.width}
          height={cover.height}
          className={theme.status === 'expired' ? 'ended' : ''}
        />
      ) : (
        <div className="ph soon-ph">
          <Icon name="sparkle" size={22} />
          <span className="small">Photos soon</span>
        </div>
      )}
      <div className="row spread wrapr" style={gap('8px')}>
        <h3 className="display h3">{theme.title}</h3>
        <TileTag theme={theme} />
      </div>
      {left && (
        <>
          <div className="daysleft" aria-label={`${left.days} days left`}>
            <i style={{ width: `${Math.round(left.fraction * 100)}%` }} />
          </div>
          <div className="row spread small">
            <span className="sec">
              {left.days} {left.days === 1 ? 'day' : 'days'} left
            </span>
            {from && (
              <span className="num sec">
                {from.name} from <span className="ink">{formatRinggit(from.adult)}</span>
                {from.duration_hours ? '' : ' first hour'}
              </span>
            )}
          </div>
        </>
      )}
      <p className="small sec">{runText(theme) ?? theme.description}</p>
    </Link>
  )
}

// Tiles use the mock's short wording ("Opens 15 Jan"); status lines elsewhere say "From 15 Jan 2027".
function TileTag({ theme }: { theme: Theme }) {
  const short = (d: string) => formatDate(d, { withYear: false })
  if (theme.status === 'limited' && theme.available_to)
    return <span className="tag warn">Until {short(theme.available_to)}</span>
  if (theme.status === 'upcoming' && theme.available_from)
    return <span className="tag accent">Opens {short(theme.available_from)}</span>
  if (theme.status === 'expired' && theme.available_to)
    return <span className="tag">Ended {short(theme.available_to)}</span>
  return null
}
