import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Link } from 'react-router'
import { Icon } from '../../../components/Icon'
import { LoadState } from '../../../components/PageShell'
import { Photo } from '../../../components/Photo'
import { StatusDot } from '../../../components/StatusDot'
import { formatDate } from '../../../lib/dates'
import { gap } from '../../../lib/style'
import { AdminTopBar } from '../AdminLayout'
import { type AdminPromotion, fetchAllPromotions, reorderPromotions } from './promotionsApi'

const STATE: Record<
  AdminPromotion['display_state'],
  { tone: 'st-ok' | 'st-info' | ''; text: string }
> = {
  showing: { tone: 'st-ok', text: 'Showing' },
  scheduled: { tone: 'st-info', text: 'Scheduled' },
  ended: { tone: '', text: 'Ended' },
  off: { tone: '', text: 'Off' },
}

function datesText(p: AdminPromotion): string {
  if (p.show_from && p.show_until) return `${formatDate(p.show_from)} – ${formatDate(p.show_until)}`
  if (p.show_until) return `Until ${formatDate(p.show_until)}`
  if (p.show_from) return `From ${formatDate(p.show_from)}`
  return 'No end date'
}

export function AdminPromotionsPage() {
  const queryClient = useQueryClient()
  const promotions = useQuery({ queryKey: ['admin', 'promotions'], queryFn: fetchAllPromotions })
  const [message, setMessage] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function move(list: AdminPromotion[], from: number, to: number) {
    const next = [...list]
    const [item] = next.splice(from, 1)
    next.splice(to, 0, item)
    setBusy(true)
    setMessage(null)
    try {
      await reorderPromotions(next.map((p) => p.id))
    } catch (e) {
      setMessage(e instanceof Error ? e.message : 'Could not reorder.')
    }
    await queryClient.invalidateQueries({ queryKey: ['admin', 'promotions'] })
    await queryClient.invalidateQueries({ queryKey: ['promotions'] })
    setBusy(false)
  }

  return (
    <>
      <AdminTopBar
        title="Promotions"
        actions={
          <Link className="btn sm" to="/admin/promotions/new">
            <Icon name="plus" size={16} /> New promotion
          </Link>
        }
      />
      <div className="abody stack" style={gap('16px')}>
        <p className="small sec">Shown on the home page in this order, only between their dates.</p>
        {!promotions.data ? (
          <LoadState isError={promotions.isError} />
        ) : promotions.data.length === 0 ? (
          <p className="sec">No promotions yet.</p>
        ) : (
          <ul className="admin-list" aria-label="All promotions">
            {promotions.data.map((p, i, list) => (
              <li
                key={p.id}
                className="row"
                style={{ ...gap('8px'), opacity: p.display_state === 'showing' ? 1 : 0.7 }}
              >
                <Link className="admin-row grow" to={`/admin/promotions/${p.id}`}>
                  <Photo path={p.poster_path} className="poster-thumb" />
                  <div className="grow">
                    <div className="strong">{p.title}</div>
                    <div className="small sec">
                      <StatusDot {...STATE[p.display_state]} />{' '}
                      <span className="mono muted">{datesText(p)}</span>
                    </div>
                  </div>
                </Link>
                <div className="stack" style={gap('2px')}>
                  <button
                    type="button"
                    className="iconbtn"
                    disabled={busy || i === 0}
                    onClick={() => move(list, i, i - 1)}
                    aria-label={`Move ${p.title} up`}
                  >
                    <Icon name="chevronU" size={16} />
                  </button>
                  <button
                    type="button"
                    className="iconbtn"
                    disabled={busy || i === list.length - 1}
                    onClick={() => move(list, i, i + 1)}
                    aria-label={`Move ${p.title} down`}
                  >
                    <Icon name="chevronD" size={16} />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
        {message && (
          <p className="small bad-text" role="alert">
            {message}
          </p>
        )}
      </div>
    </>
  )
}
