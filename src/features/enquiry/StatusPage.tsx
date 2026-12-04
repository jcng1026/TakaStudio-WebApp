import { useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router'
import { Icon, type IconName } from '../../components/Icon'
import { InstagramLink } from '../../components/InstagramLink'
import { LoadState, PageShell } from '../../components/PageShell'
import { Photo } from '../../components/Photo'
import { formatDay, formatTime, formatWhen } from '../../lib/dates'
import { gap } from '../../lib/style'
import { formatRinggit } from '../catalog/pricing'
import type { EnquiryStatus } from './enquiryApi'
import { AddressPanel, PaymentPanel } from './PaymentPanel'
import { useEnquiryStatus } from './queries'

// The customer's private status page (spec 2.3 status, AC-04, AC-07, AC-08). The link is the only way in.
// It shows the charges, the payment QR and receipt upload while anything is unpaid, and the studio address
// only while the database releases it (Reserved and paid, until 24 hours after the end). A reservation link
// reserves before payment, so a Reserved booking can still have its booking charge to pay.

const STEPS = ['Sent', 'Approved', 'Paid', 'Reserved']

const HEADINGS: Record<EnquiryStatus['status'], [string, number]> = {
  pending: ['Waiting for review', 0],
  approved: ['Approved · pay to reserve', 1],
  payment_submitted: ['Payment sent · being checked', 1],
  reserved: ['Reserved', 3],
  awaiting_closeout: ['Reserved', 3],
  done: ['Done · thank you', 3],
  no_show: ['Missed booking', 3],
  rejected: ['Not approved', 0],
  slot_taken: ['Time no longer available', 0],
  expired: ['Expired', 1],
  cancelled: ['Cancelled', 0],
}

export function StatusPage() {
  const { token = '' } = useParams()
  const status = useEnquiryStatus(token)
  const location = useLocation()
  const navigate = useNavigate()
  const justSent = (location.state as { justSent?: boolean } | null)?.justSent === true

  if (status.isPending || status.isError)
    return (
      <PageShell>
        <LoadState isError={status.isError} />
      </PageShell>
    )
  if (!status.data)
    return (
      <PageShell>
        <section className="wrap section stack" style={gap('12px')}>
          <h1 className="display h2">Link not found</h1>
          <p className="sec">
            Check that you copied the whole link. If you lost it, message the studio on Instagram
            and we&apos;ll send it again.
          </p>
        </section>
      </PageShell>
    )

  if (justSent)
    return (
      <PageShell>
        <EnquirySent
          token={token}
          isReserved={status.data.status === 'reserved'}
          onOpen={() => navigate('.', { replace: true, state: null })}
        />
      </PageShell>
    )

  const e = status.data
  const [heading, step] = HEADINGS[e.status]
  return (
    <PageShell>
      <section className="wrap" style={{ paddingTop: 16, paddingBottom: 40 }}>
        <div className="cols aside">
          <div className="stack" style={gap('20px')}>
            <div className="stack" style={gap('8px')}>
              <div className="label">Enquiry · @{e.ig_handle}</div>
              <h1 className="display h2">{heading}</h1>
            </div>
            <ol className="timeline" aria-label="Progress">
              {STEPS.map((s, i) => (
                <li key={s} className={i <= step ? 'done' : ''}>
                  {s}
                </li>
              ))}
            </ol>
            <StatusBody e={e} token={token} />
          </div>
          <div className="stack" style={gap('16px')}>
            <BookingBox e={e} />
            <InstagramLink className="btn ghost block">
              <Icon name="instagram" size={16} /> Message us
            </InstagramLink>
          </div>
        </div>
      </section>
    </PageShell>
  )
}

function Note({
  tone,
  icon,
  title,
  children,
}: {
  tone: string
  icon: IconName
  title: string
  children?: React.ReactNode
}) {
  return (
    <div className={`note-box ${tone}`} role="status">
      <Icon name={icon} />
      <div className="small">
        <div className="strong">{title}</div>
        {children && <div className="sec">{children}</div>}
      </div>
    </div>
  )
}

function PricePanel({ e }: { e: EnquiryStatus }) {
  return (
    <div className="panel stack" style={gap('4px')}>
      <div className="label" style={{ marginBottom: 6 }}>
        {e.price.final ? 'Price' : 'Estimated price'}
      </div>
      {e.price.lines.map((line, i) => (
        <div key={i} className="sum">
          <span className="sec">{line.label}</span>
          <span className="num">{formatRinggit(line.amount)}</span>
        </div>
      ))}
      <div className="sum total">
        <span>Total</span>
        <span className="num">{formatRinggit(e.price.total)}</span>
      </div>
      {!e.price.final && <p className="small muted">The final price is set when we approve.</p>}
    </div>
  )
}

function StatusBody({ e, token }: { e: EnquiryStatus; token: string }) {
  const overlap = e.notices.find((n) => n.kind === 'overlap')
  switch (e.status) {
    case 'pending':
      return (
        <>
          {overlap && (
            <Note tone="warn" icon="alert" title="Someone else asked for an overlapping time">
              {overlap.count === 1
                ? 'Another enquiry covers'
                : `${overlap.count} other enquiries cover`}{' '}
              part of your time. We review them in order. You&apos;ll see the result here.
            </Note>
          )}
          <PricePanel e={e} />
        </>
      )
    case 'approved':
      return (
        <>
          {e.payment_deadline && (
            <Note
              tone="info"
              icon="clock"
              title={`Pay by ${formatDay(e.payment_deadline)}, ${formatTime(e.payment_deadline)}`}
            >
              After that the time is released. Pay the amount below, then upload your receipt.
            </Note>
          )}
          <PaymentPanel e={e} token={token} />
          <PricePanel e={e} />
        </>
      )
    case 'payment_submitted':
      return (
        <>
          <Note tone="info" icon="clock" title="We're checking your payment">
            Your time is held while we check. You&apos;ll see Reserved here once it&apos;s
            confirmed.
          </Note>
          <PaymentPanel e={e} token={token} />
          <PricePanel e={e} />
        </>
      )
    case 'reserved':
    case 'awaiting_closeout': {
      const bookingUnpaid = e.charges.some((c) => c.kind === 'booking' && c.status !== 'paid')
      return (
        <>
          {bookingUnpaid && (
            <Note tone="info" icon="clock" title="Your time is reserved">
              Pay the booking below, then upload your receipt. The address appears here once
              it&apos;s paid.
            </Note>
          )}
          {e.address && <AddressPanel address={e.address} />}
          {/* A paid booking charge alone repeats the price panel; extensions and unpaid bookings need it. */}
          {(bookingUnpaid || e.charges.some((c) => c.kind === 'extension')) && (
            <PaymentPanel e={e} token={token} />
          )}
          <PricePanel e={e} />
        </>
      )
    }
    case 'rejected':
      return (
        <>
          <Note tone="bad" icon="x" title="We couldn't approve this enquiry">
            {e.rejection_reason && <>&ldquo;{e.rejection_reason}&rdquo;</>}
          </Note>
          <div className="row wrapr" style={gap('12px')}>
            <Link className="btn" to="/enquire">
              Send a new enquiry
            </Link>
            <Link className="link" to="/#themes">
              Browse themes
            </Link>
          </div>
        </>
      )
    case 'slot_taken':
    case 'expired':
    case 'cancelled':
      return (
        <>
          <Note tone="bad" icon="x" title="This enquiry is closed">
            {e.status === 'slot_taken'
              ? 'Another booking for this time was confirmed first.'
              : e.status === 'expired'
                ? 'The payment deadline passed, so the time was released.'
                : e.cancel_reason
                  ? `The studio cancelled this booking: “${e.cancel_reason}”`
                  : 'The studio cancelled this booking.'}
          </Note>
          <Link className="btn" to="/enquire" style={{ alignSelf: 'flex-start' }}>
            Send a new enquiry
          </Link>
        </>
      )
    default:
      return <PricePanel e={e} />
  }
}

function BookingBox({ e }: { e: EnquiryStatus }) {
  const people = [
    [e.people.models, 'model'],
    [e.people.photographers, 'photographer'],
    [e.people.helpers, 'helper'],
  ]
    .filter(([n]) => Number(n) > 0)
    .map(([n, role]) => `${n} ${role}${n === 1 ? '' : 's'}`)
    .join(', ')
  return (
    <div className="panel stack" style={gap('12px')}>
      <div className="row" style={gap('12px')}>
        <Photo path={e.themes[0]?.cover_path} className="thumb56" />
        <div className="small">
          <div className="strong">
            {e.package.name} · {e.themes.map((t) => t.title).join(', ')}
          </div>
          <div className="sec num">{formatWhen(e.starts_at, e.ends_at)}</div>
        </div>
      </div>
      <dl className="kv small">
        <dt>People</dt>
        <dd>
          {people}
          {e.people.students > 0 &&
            ` (${e.people.students} student${e.people.students === 1 ? '' : 's'})`}
        </dd>
        {e.appliances && (
          <>
            <dt>Bringing</dt>
            <dd>{e.appliances}</dd>
          </>
        )}
        {e.special_request && (
          <>
            <dt>Request</dt>
            <dd>{e.special_request}</dd>
          </>
        )}
        {e.reference_image_count > 0 && (
          <>
            <dt>Images</dt>
            <dd>
              {e.reference_image_count} reference image{e.reference_image_count === 1 ? '' : 's'}
            </dd>
          </>
        )}
      </dl>
    </div>
  )
}

const NEXT_STEPS = [
  ['We review your enquiry', 'Approved or not, the reason shows on your status page'],
  ['Pay in full after approval', 'By the deadline on your status page'],
  ['Booking reserved', 'The address and arrival notes appear on your status page'],
]
const RESERVED_STEPS = [
  ['Pay the booking', 'The amount and our payment QR are on your status page'],
  ['Upload your receipt', 'We check it and mark it paid'],
  ['See you there', 'The address and arrival notes appear on your status page once it is paid'],
]

function EnquirySent({
  token,
  isReserved,
  onOpen,
}: {
  token: string
  isReserved: boolean
  onOpen: () => void
}) {
  const [copied, setCopied] = useState(false)
  const url = `${window.location.origin}/s/${token}`
  async function copy() {
    await navigator.clipboard.writeText(url)
    setCopied(true)
  }
  return (
    <section
      className="wrap"
      style={{ paddingTop: 40, paddingBottom: 40, maxWidth: 640, margin: '0 auto' }}
    >
      <div className="stack" style={gap('16px')}>
        <span className="ink">
          <Icon name="check" size={32} />
        </span>
        <h1 className="display h2">{isReserved ? 'Reserved' : 'Enquiry sent'}</h1>
        <p className="sec">
          {isReserved
            ? 'The time is yours. Everything else happens on your private status page.'
            : "We'll review it, usually within a day. Everything happens on your private status page."}
        </p>
        <div className="panel stack" style={gap('12px')}>
          <div className="label">Your status link</div>
          <div
            className="input mono"
            style={{ fontSize: 13, wordBreak: 'break-all', padding: '10px 12px' }}
          >
            {url}
          </div>
          <div className="row wrapr" style={gap('8px')}>
            <button type="button" className="btn quiet sm" onClick={() => void copy()}>
              <Icon name="copy" size={16} /> {copied ? 'Copied' : 'Copy link'}
            </button>
          </div>
          <div className="note-box warn">
            <Icon name="alert" />
            <div className="small">
              Save this link. It&apos;s the only way back to your enquiry, and nobody else can see
              it.
            </div>
          </div>
        </div>
        <div className="stack" style={gap('10px')}>
          <div className="label">What happens next</div>
          {(isReserved ? RESERVED_STEPS : NEXT_STEPS).map(([title, text], i) => (
            <div key={title} className="row top small" style={gap('12px')}>
              <span className="mono ink">0{i + 1}</span>
              <div>
                <div className="strong">{title}</div>
                <div className="sec">{text}</div>
              </div>
            </div>
          ))}
        </div>
        <button type="button" className="btn" style={{ alignSelf: 'flex-start' }} onClick={onOpen}>
          Open my status page
        </button>
      </div>
    </section>
  )
}
