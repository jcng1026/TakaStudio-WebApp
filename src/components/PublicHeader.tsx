import { useState } from 'react'
import { Link } from 'react-router'
import { Brand } from './Brand'
import { Icon } from './Icon'
import { InstagramLink } from './InstagramLink'

const LINKS = [
  { to: '/#themes', label: 'Themes' },
  { to: '/#packages', label: 'Packages' },
  { to: '/calendar', label: 'Calendar' },
  { to: '/#how', label: 'How to book' },
]

export function PublicHeader() {
  const [menuOpen, setMenuOpen] = useState(false)
  return (
    <header className="pnav">
      <Brand />
      <nav aria-label="Main" style={{ display: 'contents' }}>
        {LINKS.map((l) => (
          <Link key={l.to} className="nl d-only" to={l.to}>
            {l.label}
          </Link>
        ))}
      </nav>
      <InstagramLink className="iconbtn" ariaLabel="Instagram">
        <Icon name="instagram" />
      </InstagramLink>
      <button
        type="button"
        className="iconbtn p-only"
        aria-label={menuOpen ? 'Close menu' : 'Menu'}
        aria-expanded={menuOpen}
        onClick={() => setMenuOpen((open) => !open)}
      >
        <Icon name={menuOpen ? 'x' : 'menu'} size={20} />
      </button>
      {menuOpen && (
        <nav aria-label="Menu" className="p-only mobile-menu">
          {LINKS.map((l) => (
            <Link key={l.to} to={l.to} onClick={() => setMenuOpen(false)}>
              {l.label}
            </Link>
          ))}
        </nav>
      )}
    </header>
  )
}
