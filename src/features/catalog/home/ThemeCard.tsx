import { Link } from 'react-router'
import { Photo } from '../../../components/Photo'
import { StatusDot } from '../../../components/StatusDot'
import type { Theme } from '../api'
import { setNumber, statusLabel } from '../themeStatus'

export function ThemeCard({ theme }: { theme: Theme }) {
  const cover = theme.theme_photos[0]
  const ended = theme.status === 'expired'
  const label = statusLabel(theme)
  return (
    <Link className="tcard" to={`/themes/${theme.slug}`} style={{ textDecoration: 'none' }}>
      <Photo
        path={cover?.storage_path}
        focal={cover?.focal_point}
        alt={cover?.alt || theme.title}
        width={cover?.width}
        height={cover?.height}
        className={`r45 ${ended ? 'ended' : ''}`}
      >
        {!cover && (
          <div className="soon-ph" style={{ position: 'absolute', inset: 0 }}>
            <span className="small">Photos soon</span>
          </div>
        )}
        <span className="idx">{setNumber(theme.set_no)}</span>
      </Photo>
      <div className="t">{theme.title}</div>
      <div className="m">
        <StatusDot tone={label.tone} text={ended ? `${label.text} · view only` : label.text} />
      </div>
    </Link>
  )
}
