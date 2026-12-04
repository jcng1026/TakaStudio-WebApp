import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Link, useParams } from 'react-router'
import { Icon } from '../../../components/Icon'
import { LoadState } from '../../../components/PageShell'
import { StatusDot } from '../../../components/StatusDot'
import { formatDay, formatTime, formatWhen } from '../../../lib/dates'
import { gap } from '../../../lib/style'
import { formatRinggit } from '../../catalog/pricing'
import { AdminTopBar } from '../AdminLayout'
import { ApproveSheet, OpenDmLink, RejectSheet } from './DecisionSheets'
import {
  ACTIVE_STATUSES,
  type AdminCharge,
  type AdminEnquiry,
  type EnquiryDetail,
  fetchEnquiry,
  fetchEnquiryDetail,
  signedUrls,
} from './enquiriesApi'
import { ENQUIRY_STATUS, statusLink } from './messages'
import { CancelSheet, ChargesPanel, ExtendSheet, MarkPaidSheet } from './PaymentSheets'

const NSFW_LABEL = {
  slight: 'Slight · suggestive',
  moderate: 'Moderate · lewd',
  heavy: 'Heavy · explicit',
}
const ROLE_LABEL = { model: 'Model', photographer: 'Photographer', helper: 'Helper' }

type OpenSheet = 'approve' | 'reject' | 'cancel' | 'extend' | { markPaid: AdminCharge } | null

/** One enquiry: collisions first, then the booking, charges, participants, customer and price (spec 2.3, AC-06). */
export function EnquiryReviewPage() {
  const { id = '' } = useParams()
  const queryClient = useQueryClient()
  const enquiry = useQuery({ queryKey: ['admin', 'enquiry', id], queryFn: () => fetchEnquiry(id) })
  // Every detail read is audited, so it is fetched once per visit rather than on each window focus.
  const detail = useQuery({
    queryKey: ['admin', 'enquiry-detail', id],
    queryFn: () => fetchEnquiryDetail(id),
    staleTime: Infinity,
    refetchOnWindowFocus: false,
  })
  const [sheet, setSheet] = useState<OpenSheet>(null)

  if (!enquiry.data || !detail.data) {
    return (
      <>
        <AdminTopBar title="Enquiry" />
        <div className="abody">
          <LoadState isError={enquiry.isError || detail.isError} />
        </div>
      </>
    )
  }
  const e = enquiry.data
  const d = detail.data
  const link = statusLink(window.location.origin, d.status_token)

  async function onDecided() {
    setSheet(null)
    await queryClient.invalidateQueries({ queryKey: ['admin', 'enquiries'] })
    await queryClient.invalidateQueries({ queryKey: ['admin', 'enquiry', id] })
    await queryClient.invalidateQueries({ queryKey: ['admin', 'enquiry-detail', id] })
  }

  const isReserved = e.status === 'reserved' || e.status === 'awaiting_closeout'
  const actions =
    e.status === 'pending' ? (
      <div className="row" style={gap('8px')}>
        <OpenDmLink enquiry={e} detail={d} link={link} />
        <button type="button" className="btn danger sm" onClick={() => setSheet('reject')}>
          Reject
        </button>
        <button type="button" className="btn sm" onClick={() => setSheet('approve')}>
          Approve
        </button>
      </div>
    ) : (
      ACTIVE_STATUSES.includes(e.status) && (
        <div className="row" style={gap('8px')}>
          <button type="button" className="btn danger sm" onClick={() => setSheet('cancel')}>
            Cancel booking
          </button>
          {isReserved && (
            <button type="button" className="btn sm" onClick={() => setSheet('extend')}>
              <Icon name="plus" size={16} /> Add time
            </button>
          )}
        </div>
      )
    )
  const sheetProps = {
    enquiry: e,
    detail: d,
    link,
    onClose: () => setSheet(null),
    onDone: onDecided,
  }

  return (
    <>
      <AdminTopBar title="Enquiry review" />
      <div className="abody stack" style={gap('16px')}>
        <Link className="link small" to="/admin/enquiries">
          ← All enquiries
        </Link>
        <div className="cols aside">
          <div className="stack" style={gap('16px')}>
            <div className="row spread wrapr" style={gap('12px')}>
              <div className="stack" style={gap('6px')}>
                <div className="row" style={gap('8px')}>
                  <StatusDot {...ENQUIRY_STATUS[e.status]} />
                  <span className="mono muted">
                    Sent {formatDay(e.submitted_at)}, {formatTime(e.submitted_at)}
                  </span>
                </div>
                <div className="row wrapr" style={gap('8px')}>
                  <h1 className="strong" style={{ fontSize: 20 }}>
                    @{e.ig_handle}
                  </h1>
                  {d.history.enquiries > 0 && (
                    <span className="tag accent">
                      Returning · {d.history.enquiries} enquir
                      {d.history.enquiries === 1 ? 'y' : 'ies'}
                    </span>
                  )}
                </div>
              </div>
              {actions}
            </div>
            <Collisions d={d} />
            <BookingPanel e={e} d={d} />
            <ChargesPanel e={e} d={d} onMarkPaid={(charge) => setSheet({ markPaid: charge })} />
            <Participants d={d} />
          </div>
          <div className="stack" style={gap('16px')}>
            <CustomerPanel e={e} d={d} />
            <PricePanel e={e} />
            <StatusLinkPanel link={link} />
          </div>
        </div>
      </div>
      {sheet === 'approve' && <ApproveSheet {...sheetProps} />}
      {sheet === 'reject' && <RejectSheet {...sheetProps} />}
      {sheet === 'cancel' && <CancelSheet {...sheetProps} />}
      {sheet === 'extend' && <ExtendSheet {...sheetProps} />}
      {typeof sheet === 'object' && sheet && (
        <MarkPaidSheet {...sheetProps} charge={sheet.markPaid} />
      )}
    </>
  )
}

function Collisions({ d }: { d: EnquiryDetail }) {
  if (d.collisions.length === 0) return null
  return (
    <section
      className="panel stack"
      style={{ ...gap('12px'), borderColor: 'rgba(224,164,71,.45)' }}
    >
      <div className="row" style={gap('8px')}>
        <span style={{ color: 'var(--warn)' }}>
          <Icon name="alert" />
        </span>
        <h2 className="strong">Collisions</h2>
      </div>
      <ul className="list small">
        {d.collisions.map((c) => (
          <li key={`${c.enquiry_id}-${c.theme_title}`} className="row spread wrapr">
            <span>
              <Link className="link" to={`/admin/enquiries/${c.enquiry_id}`}>
                @{c.ig_handle}
              </Link>{' '}
              · {c.theme_title} {formatTime(c.starts_at)}–{formatTime(c.ends_at)}
              {c.acknowledged && (
                <span className="muted"> · customer accepted the partly reserved theme</span>
              )}
            </span>
            <StatusDot {...ENQUIRY_STATUS[c.status]} />
          </li>
        ))}
      </ul>
      <p className="small muted">
        Only one overlapping enquiry can be approved at a time. The others stay pending until it is
        paid or expires.
      </p>
    </section>
  )
}

function BookingPanel({ e, d }: { e: AdminEnquiry; d: EnquiryDetail }) {
  const images = useQuery({
    queryKey: ['admin', 'signed-urls', d.reference_images],
    queryFn: async () => {
      const urls = await signedUrls(d.reference_images)
      return d.reference_images.flatMap((path) => urls.get(path) ?? [])
    },
    enabled: d.reference_images.length > 0,
    staleTime: 5 * 60_000,
  })
  return (
    <div className="panel">
      <dl className="kv">
        <dt>Package</dt>
        <dd>{e.package.name}</dd>
        <dt>Themes</dt>
        <dd>{e.enquiry_themes.map((t) => t.theme.title).join(', ')}</dd>
        <dt>When</dt>
        <dd className="num">{formatWhen(e.starts_at, e.ends_at)}</dd>
        <dt>Equipment</dt>
        <dd>{e.appliances || <span className="muted">None</span>}</dd>
        <dt>NSFW</dt>
        <dd>
          {d.nsfw_level ? (
            <span className="tag warn">
              <Icon name="eyeOff" size={12} /> {NSFW_LABEL[d.nsfw_level]}
            </span>
          ) : (
            'No'
          )}
        </dd>
        <dt>Request</dt>
        <dd>
          {e.special_request || <span className="muted">None</span>}
          {images.data && images.data.length > 0 && (
            <div className="row wrapr" style={{ ...gap('6px'), marginTop: 8 }}>
              {images.data.map((url, i) => (
                <a key={url} href={url} target="_blank" rel="noopener noreferrer">
                  <img className="thumb56" src={url} alt={`Reference image ${i + 1}`} />
                </a>
              ))}
            </div>
          )}
        </dd>
      </dl>
    </div>
  )
}

function Participants({ d }: { d: EnquiryDetail }) {
  return (
    <div className="panel flush">
      <table className="table small">
        <thead>
          <tr>
            <th>Participant</th>
            <th>Role</th>
            <th>Student</th>
          </tr>
        </thead>
        <tbody>
          {d.participants.map((p, i) => (
            <tr key={i}>
              <td>{p.nickname}</td>
              <td className="sec">{ROLE_LABEL[p.role]}</td>
              <td>{p.is_student && <span className="tag">Student</span>}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function CustomerPanel({ e, d }: { e: AdminEnquiry; d: EnquiryDetail }) {
  return (
    <div className="panel stack" style={gap('10px')}>
      <div className="label">Customer</div>
      <dl className="kv small">
        <dt>Name</dt>
        <dd>{d.name}</dd>
        <dt>Phone</dt>
        <dd className="num">{d.phone ?? <span className="muted">Deleted</span>}</dd>
        <dt>Instagram</dt>
        <dd>@{e.ig_handle}</dd>
        <dt>Past</dt>
        <dd>
          {d.history.done} done, {d.history.no_shows} no-show{d.history.no_shows === 1 ? '' : 's'}
        </dd>
      </dl>
      <p className="mono muted" style={{ fontSize: 11 }}>
        Viewing customer details is logged.
      </p>
    </div>
  )
}

function PricePanel({ e }: { e: AdminEnquiry }) {
  const lines = e.price_lines ?? e.quote.lines
  return (
    <div className="panel stack" style={gap('4px')}>
      <div className="label" style={{ marginBottom: 6 }}>
        {e.price_lines ? 'Price' : 'Quoted price'}
      </div>
      {lines.map((line, i) => (
        <div key={i} className="sum">
          <span className="sec">{line.label}</span>
          <span className="num">{formatRinggit(line.amount)}</span>
        </div>
      ))}
      <div className="sum total">
        <span>Total</span>
        <span className="num">{formatRinggit(e.total ?? e.quote.total)}</span>
      </div>
      {e.payment_deadline && (
        <p className="small sec">
          Pay by {formatDay(e.payment_deadline)}, {formatTime(e.payment_deadline)}
        </p>
      )}
      {e.rejection_reason && <p className="small sec">Reason: {e.rejection_reason}</p>}
      {e.cancel_reason && <p className="small sec">Cancelled: {e.cancel_reason}</p>}
    </div>
  )
}

function StatusLinkPanel({ link }: { link: string }) {
  const [copied, setCopied] = useState(false)
  async function copy() {
    await navigator.clipboard.writeText(link)
    setCopied(true)
  }
  return (
    <div className="panel stack" style={gap('8px')}>
      <div className="label">Status link</div>
      <div className="mono small sec" style={{ wordBreak: 'break-all' }}>
        {link}
      </div>
      <button
        type="button"
        className="btn sm quiet"
        style={{ alignSelf: 'flex-start' }}
        onClick={() => void copy()}
      >
        <Icon name="copy" size={16} /> {copied ? 'Copied' : 'Copy link'}
      </button>
    </div>
  )
}
