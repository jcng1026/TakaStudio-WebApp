import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { InstagramLink } from '../../../components/InstagramLink'
import { studioDate } from '../../../lib/dates'
import { mediaUrl } from '../../../lib/media'
import { STUDIO } from '../../../lib/studio'
import { gap } from '../../../lib/style'
import type { Theme } from '../api'
import { isBookable, statusLabel } from '../themeStatus'

/** Studio front: a collage of up to three open themes, the pitch, and the way in. */
export function FrontSection({ themes }: { themes: Theme[] }) {
  const tiles = themes.filter((t) => isBookable(t.status) && t.theme_photos.length).slice(0, 3)
  return (
    <section className="wrap front">
      {tiles.length > 0 && (
        <div className="collage">
          {tiles.map((t, i) => {
            // Each tile is itself the design's .ph frame, so it renders its image directly.
            const cover = t.theme_photos[0]
            const src = mediaUrl(cover.storage_path)
            return (
              <Link key={t.id} to={`/themes/${t.slug}`} className="ph">
                {src && (
                  <img
                    src={src}
                    alt={cover.alt || t.title}
                    width={cover.width ?? undefined}
                    height={cover.height ?? undefined}
                    style={{ objectPosition: cover.focal_point }}
                    loading={i === 0 ? 'eager' : 'lazy'}
                  />
                )}
                <span className="cap">
                  <b>{t.title}</b>
                  <span>{statusLabel(t).text}</span>
                </span>
              </Link>
            )
          })}
        </div>
      )}
      <div className="copy stack" style={gap('20px')}>
        <h1 className="display h1">Themed photo sets for cosplay and portraits</h1>
        <p className="lead">
          Rooms in {STUDIO.area}, from a neon reactor to a candlelit bar. Book by the hour, or bring
          the whole crew.
        </p>
        <div className="row wrapr" style={gap('12px')}>
          <Link className="btn" to="/#themes">
            See the themes
          </Link>
          <InstagramLink className="btn ghost">Message us on Instagram</InstagramLink>
        </div>
        <QuickSearch />
        <Link className="link small" to="/calendar" style={{ alignSelf: 'flex-start' }}>
          Or open the full calendar
        </Link>
      </div>
    </section>
  )
}

/** Pick a day and see which themes are free on it (/find). */
function QuickSearch() {
  const navigate = useNavigate()
  const today = studioDate()
  const [date, setDate] = useState(today)
  return (
    <form
      className="quick"
      onSubmit={(e) => {
        e.preventDefault()
        navigate(`/find?date=${date >= today ? date : today}`)
      }}
    >
      <label className="field">
        <span>Date</span>
        <input
          type="date"
          className="input"
          min={today}
          value={date}
          onChange={(e) => setDate(e.target.value)}
          required
        />
      </label>
      <button type="submit" className="btn">
        See free themes
      </button>
    </form>
  )
}
