import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { Icon } from '../../../components/Icon'
import { Sheet } from '../../../components/Sheet'
import { StatusDot } from '../../../components/StatusDot'
import { formatDay, formatTime } from '../../../lib/dates'
import { gap } from '../../../lib/style'
import { formatRinggit } from '../../catalog/pricing'
import { MessagePreview, SentSheet, type SheetProps } from './DecisionSheets'
import {
  ACTIVE_STATUSES,
  type AdminCharge,
  type AdminEnquiry,
  cancelEnquiry,
  CollisionError,
  type EnquiryDetail,
  type ExtensionCollision,
  type ExtensionRate,
  extendBooking,
  markChargePaid,
  type PaymentMethod,
  signedUrls,
  useTemplates,
} from './enquiriesApi'
import { ENQUIRY_STATUS, fillTemplate, messageValues, sendViaInstagram } from './messages'

// Charges, mark paid, cancel and extensions (spec 1.5.4 Payment, 2.3 charge-mark-paid and booking-extend,
// AC-07, AC-17). The database decides what each step may do; these sheets show the outcome and, when the
// customer should hear about it, copy the Instagram message.

const CHARGE_TAG: Record<AdminCharge['status'], [string, string]> = {
  unpaid: ['Unpaid', 'warn'],
  proof_uploaded: ['Receipt to check', 'accent'],
  paid: ['Paid', 'ok'],
  void: ['Void', ''],
}
const METHOD_LABEL: Record<PaymentMethod, string> = { duitnow: 'DuitNow', cash: 'Cash' }

function useReceiptUrls(d: EnquiryDetail) {
  const paths = d.receipts.map((r) => r.storage_path)
  return useQuery({
    queryKey: ['admin', 'signed-urls', paths],
    queryFn: () => signedUrls(paths),
    enabled: paths.length > 0,
    staleTime: 5 * 60_000,
  })
}

function fillMessage(body: string, e: AdminEnquiry, d: EnquiryDetail, link: string): string {
  return fillTemplate(body, { ...messageValues(e, d, link), total: null, deadline: null })
}

/** Each charge with its state, the customer's receipt and a Mark paid button. */
export function ChargesPanel({
  e,
  d,
  onMarkPaid,
}: {
  e: AdminEnquiry
  d: EnquiryDetail
  onMarkPaid: (charge: AdminCharge) => void
}) {
  const urls = useReceiptUrls(d)
  if (e.charges.length === 0) return null
  const canPay = ACTIVE_STATUSES.includes(e.status)
  return (
    <section className="panel stack" style={gap('12px')} aria-label="Charges">
      <div className="label">Charges</div>
      {e.charges.map((c) => {
        const [text, tone] = CHARGE_TAG[c.status]
        const receipt = d.receipts.find((r) => r.charge_id === c.id)
        const url = receipt && urls.data?.get(receipt.storage_path)
        return (
          <div key={c.id} className="row spread wrapr" style={gap('10px')}>
            <div className="row" style={gap('10px')}>
              {url && (
                <a href={url} target="_blank" rel="noopener noreferrer">
                  <img className="thumb56" src={url} alt={`Receipt for ${c.label}`} />
                </a>
              )}
              <div className="small">
                <div className="strong">
                  {c.label} · <span className="num">{formatRinggit(c.amount)}</span>
                </div>
                <div className="row wrapr" style={gap('6px')}>
                  <span className={`tag ${tone}`}>{text}</span>
                  {c.method && c.paid_at && (
                    <span className="sec">
                      {METHOD_LABEL[c.method]}, {formatDay(c.paid_at)} {formatTime(c.paid_at)}
                    </span>
                  )}
                  {receipt && c.status === 'proof_uploaded' && (
                    <span className="sec">
                      Sent {formatDay(receipt.uploaded_at)} {formatTime(receipt.uploaded_at)}
                    </span>
                  )}
                </div>
              </div>
            </div>
            {canPay && (c.status === 'unpaid' || c.status === 'proof_uploaded') && (
              <button type="button" className="btn sm" onClick={() => onMarkPaid(c)}>
                Mark paid
              </button>
            )}
          </div>
        )
      })}
    </section>
  )
}

export function MarkPaidSheet({
  enquiry: e,
  detail: d,
  link,
  charge,
  onClose,
  onDone,
}: SheetProps & { charge: AdminCharge }) {
  const templates = useTemplates()
  const urls = useReceiptUrls(d)
  const receipt = d.receipts.find((r) => r.charge_id === charge.id)
  const receiptUrl = receipt && urls.data?.get(receipt.storage_path)
  const [method, setMethod] = useState<PaymentMethod>(receipt ? 'duitnow' : 'cash')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [sent, setSent] = useState<{ message: string; copied: boolean } | null>(null)
  // Paying the booking charge of an Approved or Payment submitted enquiry reserves it (AC-07).
  const reserves = charge.kind === 'booking' && ['approved', 'payment_submitted'].includes(e.status)
  const message = fillMessage(templates.data?.reserved ?? '', e, d, link)

  async function markPaid() {
    setError(null)
    setBusy(true)
    try {
      await markChargePaid(charge, method)
      if (reserves) setSent({ message, copied: await sendViaInstagram(message, e.ig_handle) })
      else await onDone()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong.')
    }
    setBusy(false)
  }

  if (sent) return <SentSheet title="Reserved" handle={e.ig_handle} {...sent} onDone={onDone} />
  return (
    <Sheet
      label={`Mark ${charge.label} paid`}
      heading={<h2 className="display h3">Mark paid · {formatRinggit(charge.amount)}</h2>}
      onClose={onClose}
    >
      {receiptUrl ? (
        <a href={receiptUrl} target="_blank" rel="noopener noreferrer">
          <img
            src={receiptUrl}
            alt={`Receipt for ${charge.label}`}
            style={{ maxHeight: 320, maxWidth: '100%', borderRadius: 'var(--r-sm)' }}
          />
        </a>
      ) : (
        <p className="small sec">No receipt uploaded. Check the bank app or count the cash.</p>
      )}
      <div className="stack" style={gap('8px')} role="radiogroup" aria-label="Paid by">
        {(['duitnow', 'cash'] as const).map((m) => (
          <label key={m} className={`opt ${method === m ? 'on' : ''}`}>
            <input
              type="radio"
              name="method"
              className="sr-only"
              checked={method === m}
              onChange={() => setMethod(m)}
            />
            <span className={`radio ${method === m ? 'on' : ''}`} aria-hidden="true" />
            <div className="small strong">{METHOD_LABEL[m]}</div>
          </label>
        ))}
      </div>
      {reserves && (
        <>
          <p className="small sec">
            This reserves the time. Pending enquiries that overlap it are closed as Slot taken.
          </p>
          <MessagePreview message={message} template="Reserved" />
        </>
      )}
      {error && (
        <p className="small bad-text" role="alert">
          {error}
        </p>
      )}
      <button
        type="button"
        className="btn block"
        disabled={busy || (reserves && !templates.data)}
        onClick={() => void markPaid()}
      >
        {reserves && <Icon name="instagram" size={16} />}{' '}
        {busy ? 'Saving…' : reserves ? 'Mark paid, copy message and open DM' : 'Mark paid'}
      </button>
    </Sheet>
  )
}

export function CancelSheet({ enquiry: e, detail: d, link, onClose, onDone }: SheetProps) {
  const templates = useTemplates()
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [sent, setSent] = useState<{ message: string; copied: boolean } | null>(null)
  const message = fillMessage(templates.data?.cancelled ?? '', e, d, link)
  const paid = e.charges.filter((c) => c.status === 'paid').reduce((sum, c) => sum + c.amount, 0)
  const toCheck = e.charges.filter((c) => c.status === 'proof_uploaded').length

  async function cancel() {
    setError(null)
    if (!reason.trim())
      return setError('Write a reason. The customer sees it on their status page.')
    setBusy(true)
    try {
      await cancelEnquiry(e, reason)
      setSent({ message, copied: await sendViaInstagram(message, e.ig_handle) })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong.')
    }
    setBusy(false)
  }

  if (sent) return <SentSheet title="Cancelled" handle={e.ig_handle} {...sent} onDone={onDone} />
  return (
    <Sheet
      label={`Cancel @${e.ig_handle}`}
      heading={<h2 className="display h3">Cancel @{e.ig_handle}</h2>}
      onClose={onClose}
    >
      <label className="field">
        <span>Reason</span>
        <div className="input area">
          <textarea
            rows={3}
            maxLength={1000}
            placeholder="e.g. The studio is closed that day for repairs."
            value={reason}
            onChange={(ev) => setReason(ev.target.value)}
          />
        </div>
        <small>Shown on the customer&apos;s status page.</small>
      </label>
      <p className="small sec">
        Unpaid charges are voided.
        {paid > 0 &&
          ` ${formatRinggit(paid)} is already paid and stays paid: refund it outside the app.`}
      </p>
      {toCheck > 0 && (
        <div className="note-box warn" role="status">
          <Icon name="alert" />
          <div className="small">
            {toCheck === 1 ? 'A receipt is' : `${toCheck} receipts are`} waiting to be checked. If
            the money arrived, mark it paid first so the refund is on record; cancelling voids it.
          </div>
        </div>
      )}
      <MessagePreview message={message} template="Cancelled" />
      {error && (
        <p className="small bad-text" role="alert">
          {error}
        </p>
      )}
      <button
        type="button"
        className="btn danger block"
        disabled={busy || !templates.data}
        onClick={() => void cancel()}
      >
        <Icon name="instagram" size={16} />{' '}
        {busy ? 'Cancelling…' : 'Cancel booking, copy message and open DM'}
      </button>
    </Sheet>
  )
}

const MINUTE_OPTIONS = Array.from({ length: 24 }, (_, i) => (i + 1) * 30)

function durationText(minutes: number): string {
  const hours = minutes / 60
  return minutes < 60 ? `${minutes} minutes` : `${hours} hour${hours === 1 ? '' : 's'}`
}

export function ExtendSheet({ enquiry: e, onClose, onDone }: SheetProps) {
  const [minutes, setMinutes] = useState(60)
  const [rate, setRate] = useState<ExtensionRate>('adult')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [collisions, setCollisions] = useState<ExtensionCollision[] | null>(null)
  const newEnd = new Date(Date.parse(e.ends_at) + minutes * 60_000).toISOString()

  async function extend(override: boolean) {
    setError(null)
    setBusy(true)
    try {
      await extendBooking(e, minutes, rate, override)
      await onDone()
    } catch (err) {
      if (err instanceof CollisionError) setCollisions(err.collisions)
      else setError(err instanceof Error ? err.message : 'Something went wrong.')
    }
    setBusy(false)
  }

  return (
    <Sheet
      label={`Add time for @${e.ig_handle}`}
      heading={<h2 className="display h3">Add time</h2>}
      onClose={onClose}
    >
      <label className="field">
        <span>Extra time</span>
        <div className="input">
          <select
            value={minutes}
            onChange={(ev) => {
              setMinutes(Number(ev.target.value))
              setCollisions(null)
            }}
          >
            {MINUTE_OPTIONS.map((m) => (
              <option key={m} value={m}>
                {durationText(m)}
              </option>
            ))}
          </select>
        </div>
        <small className="num">
          Ends {formatTime(newEnd)} instead of {formatTime(e.ends_at)}
        </small>
      </label>
      <div className="chips" role="radiogroup" aria-label="Rate">
        {(['adult', 'student'] as const).map((r) => (
          <button
            key={r}
            type="button"
            role="radio"
            aria-checked={rate === r}
            className={`chip ${rate === r ? 'on' : ''}`}
            onClick={() => setRate(r)}
          >
            {r === 'adult' ? 'Adult rate' : 'Student rate'}
          </button>
        ))}
      </div>
      <p className="small sec">
        Adds an unpaid charge at the theme&apos;s extra-hour rate. The customer sees it on their
        status page.
      </p>
      {collisions && (
        <div className="note-box warn" role="alert">
          <Icon name="alert" />
          <div className="small stack" style={gap('6px')}>
            <div className="strong">The extra time overlaps</div>
            <ul className="list">
              {collisions.map((c) => (
                <li key={c.enquiry_id} className="row spread wrapr" style={gap('8px')}>
                  <span className="num">
                    @{c.ig_handle} · {formatTime(c.starts_at)}–{formatTime(c.ends_at)}
                  </span>
                  <StatusDot {...ENQUIRY_STATUS[c.status]} />
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
      {error && (
        <p className="small bad-text" role="alert">
          {error}
        </p>
      )}
      <button
        type="button"
        className={`btn block ${collisions ? 'danger' : ''}`}
        disabled={busy}
        onClick={() => void extend(collisions !== null)}
      >
        {busy ? 'Adding…' : collisions ? 'Add the time anyway' : `Add ${durationText(minutes)}`}
      </button>
    </Sheet>
  )
}
