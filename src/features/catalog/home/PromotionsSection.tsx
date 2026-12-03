import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { Link } from 'react-router'
import { Icon } from '../../../components/Icon'
import { Photo } from '../../../components/Photo'
import { gap } from '../../../lib/style'
import type { Promotion } from '../api'

function PromoPoster({ promo }: { promo: Promotion }) {
  if (promo.poster_path) {
    return <Photo path={promo.poster_path} alt={promo.title} className="promo-poster" />
  }
  // No poster uploaded: a text poster in the design's style.
  return (
    <div className="ph promo-poster poster-d">
      <div className="poster-text">
        <span className="mono">{promo.when_label}</span>
        <b className="display">{promo.title}</b>
      </div>
    </div>
  )
}

function PromoLink({ promo }: { promo: Promotion }) {
  if (!promo.button_link || !promo.button_label) return null
  // button_link is a site path (never //host) or an https link: checked by the database and by Zod.
  return promo.button_link.startsWith('/') ? (
    <Link className="btn block" to={promo.button_link}>
      {promo.button_label}
    </Link>
  ) : (
    <a className="btn block" href={promo.button_link} target="_blank" rel="noopener noreferrer">
      {promo.button_label}
    </a>
  )
}

function PromoSheet({ promo, onClose }: { promo: Promotion; onClose: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])
  return createPortal(
    <div
      className="overlay promo-sheet app-fixed"
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div
        className="sheet stack"
        style={gap('12px')}
        role="dialog"
        aria-modal="true"
        aria-label={promo.title}
      >
        <div className="grabber" />
        <div className="row spread">
          <span className="when">{promo.when_label}</span>
          <button type="button" className="iconbtn" onClick={onClose} aria-label="Close" autoFocus>
            <Icon name="x" />
          </button>
        </div>
        <div className="sheet-poster">
          <PromoPoster promo={promo} />
        </div>
        <h3 className="display h3">{promo.title}</h3>
        {promo.body && <p className="small sec">{promo.body}</p>}
        {promo.fine_print && <p className="small muted">{promo.fine_print}</p>}
        <PromoLink promo={promo} />
      </div>
    </div>,
    document.body,
  )
}

interface PromotionsSectionProps {
  promotions: Promotion[] | undefined
  isError: boolean
}

export function PromotionsSection({ promotions, isError }: PromotionsSectionProps) {
  const [openId, setOpenId] = useState<string | null>(null)
  if (isError) {
    return (
      <section className="wrap section" role="alert">
        <p className="small sec">Promotions couldn't be loaded right now.</p>
      </section>
    )
  }
  if (!promotions?.length) return null
  const open = promotions.find((p) => p.id === openId)
  return (
    <section className="cream cream-band" aria-labelledby="promotions-heading">
      <div className="wrap">
        <div className="row spread" style={{ marginBottom: 16, ...gap('12px') }}>
          <h2 className="display h2" id="promotions-heading">
            Promotions
          </h2>
          <span className="small muted">{promotions.length} running</span>
        </div>
        <div className="strip">
          {promotions.map((p) => (
            <button
              key={p.id}
              type="button"
              className="pcard2"
              aria-label={`${p.title}: see details`}
              onClick={() => setOpenId(p.id)}
            >
              <PromoPoster promo={p} />
              <span className="d">{p.when_label}</span>
              <span className="t">{p.title}</span>
            </button>
          ))}
        </div>
        <p className="small muted p-only" style={{ marginTop: 12 }}>
          Swipe for more · tap a poster for details
        </p>
        <p className="small muted d-only" style={{ marginTop: 12 }}>
          Select a poster for details
        </p>
      </div>
      {open && <PromoSheet promo={open} onClose={() => setOpenId(null)} />}
    </section>
  )
}
