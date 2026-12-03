import { useState } from 'react'
import { gap } from '../../../lib/style'
import type { Theme, ThemeStatus } from '../api'
import { ThemeCard } from './ThemeCard'

const FILTERS: { label: string; matches: (s: ThemeStatus) => boolean }[] = [
  { label: 'All', matches: () => true },
  { label: 'Open', matches: (s) => s === 'active' },
  { label: 'Limited time', matches: (s) => s === 'limited' },
  { label: 'Upcoming', matches: (s) => s === 'upcoming' },
  { label: 'Ended', matches: (s) => s === 'expired' },
]

export function ThemesSection({ themes }: { themes: Theme[] }) {
  const [filter, setFilter] = useState(FILTERS[0].label)
  const active = FILTERS.find((f) => f.label === filter) ?? FILTERS[0]
  const shown = themes.filter((t) => active.matches(t.status))
  return (
    <section className="wrap section" id="themes" aria-labelledby="themes-heading">
      <div className="row spread wrapr" style={{ ...gap('16px'), marginBottom: 16 }}>
        <h2 className="display h2" id="themes-heading">
          All themes <span className="mono muted">{themes.length} sets</span>
        </h2>
        <div className="chips" role="group" aria-label="Filter themes">
          {FILTERS.map((f) => (
            <button
              key={f.label}
              type="button"
              className={`chip ${f.label === filter ? 'on' : ''}`}
              aria-pressed={f.label === filter}
              onClick={() => setFilter(f.label)}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>
      {shown.length ? (
        <div className="tgrid">
          {shown.map((t) => (
            <ThemeCard key={t.id} theme={t} />
          ))}
        </div>
      ) : (
        <p className="sec">No themes here right now.</p>
      )}
    </section>
  )
}
