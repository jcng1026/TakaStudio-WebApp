import { useQuery, keepPreviousData } from '@tanstack/react-query'
import { Photo } from '../../components/Photo'
import { formatWhen } from '../../lib/dates'
import { gap } from '../../lib/style'
import type { Package, Theme } from '../catalog/api'
import { formatRinggit } from '../catalog/pricing'
import type { EnquiryDraft } from './draft'
import { quoteEnquiry, type TimeChoice } from './enquiryApi'

// The "Your enquiry" panel beside the form (desktop) and the estimate bar at the bottom (phone). The
// price comes from the database (public.quote_enquiry), the same function that prices the enquiry.

interface SummaryProps {
  draft: EnquiryDraft
  pkg: Package
  time: TimeChoice | null
  themes: Theme[]
  pricedThemeIds: string[]
}

export function EnquirySummary({ draft, pkg, time, themes, pricedThemeIds }: SummaryProps) {
  const students = draft.people.filter((p) => p.isStudent).length
  const quote = useQuery({
    queryKey: ['enquiry-quote', pkg.id, time, pricedThemeIds, draft.people.length, students],
    queryFn: () => quoteEnquiry(pkg.id, time, pricedThemeIds, draft.people.length, students),
    placeholderData: keepPreviousData,
  })
  const chosen = themes.filter((t) => pricedThemeIds.includes(t.id))
  const cover = chosen[0]?.theme_photos[0]
  const total = quote.data ? formatRinggit(quote.data.total) : '…'

  return (
    <>
      <aside
        className="d-only"
        style={{ display: 'block', position: 'sticky', top: 80, alignSelf: 'start' }}
      >
        <div className="panel stack" style={gap('12px')}>
          <div className="label">Your enquiry</div>
          <div className="row" style={gap('12px')}>
            <Photo path={cover?.storage_path} focal={cover?.focal_point} className="thumb56" />
            <div className="small">
              <div className="strong">
                {pkg.name}
                {pkg.theme_count !== null && ` · ${chosen.length} of ${pkg.theme_count} themes`}
              </div>
              <div className="sec">{chosen.map((t) => t.title).join(', ') || 'No theme yet'}</div>
              <div className="sec num">
                {time ? formatWhen(time.start, time.end) : 'No time yet'}
              </div>
            </div>
          </div>
          <div className="divider" />
          {quote.data?.lines.map((line) => (
            <div key={line.label} className="sum">
              <span className="sec">{line.label}</span>
              <span className="num">{formatRinggit(line.amount)}</span>
            </div>
          ))}
          <div className="sum total" aria-live="polite">
            <span>Estimated total</span>
            <span className="num">{total}</span>
          </div>
          <p className="small muted">The final price is set when we approve your enquiry.</p>
        </div>
      </aside>
      <div className="sticky-cta p-only">
        <div className="grow">
          <div className="mono muted">Estimated</div>
          <div className="num strong">{total}</div>
        </div>
        <button type="submit" form="enquiry-form" className="btn">
          Send enquiry
        </button>
      </div>
    </>
  )
}
