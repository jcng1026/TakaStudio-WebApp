import { useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Icon } from '../../components/Icon'
import { mediaUrl } from '../../lib/media'
import { gap } from '../../lib/style'
import { toWebp } from '../../lib/webp'
import { formatRinggit } from '../catalog/pricing'
import { type EnquiryStatus, type StatusCharge, uploadReceipt } from './enquiryApi'

// What the customer owes and how to pay (spec 1.5.4 Payment, AC-07): each charge with its state, the studio's
// DuitNow QR while anything is unpaid, and a receipt upload per charge. The studio marks charges paid by hand.

const CHARGE_STATE: Record<StatusCharge['status'], [string, string]> = {
  unpaid: ['To pay', 'warn'],
  proof_uploaded: ['Receipt sent · being checked', ''],
  paid: ['Paid', 'ok'],
}

export function PaymentPanel({ e, token }: { e: EnquiryStatus; token: string }) {
  const unpaid = e.charges.filter((c) => c.status === 'unpaid')
  const dueTotal = unpaid.reduce((sum, c) => sum + c.amount, 0)
  const qr = mediaUrl(e.payment?.qr_path)
  return (
    <div className="panel stack" style={gap('14px')}>
      <div className="label">Payment</div>
      <div className="stack" style={gap('10px')}>
        {e.charges.map((c) => (
          <ChargeRow key={c.id} charge={c} token={token} />
        ))}
      </div>
      {e.payment && unpaid.length > 0 && (
        <div className="stack" style={gap('10px')}>
          <div className="sum total">
            <span>To pay now</span>
            <span className="num">{formatRinggit(dueTotal)}</span>
          </div>
          {qr ? (
            <div className="stack" style={gap('8px')}>
              <img
                src={qr}
                alt="Studio DuitNow QR code"
                className="pay-qr"
                width={240}
                height={240}
              />
              <p className="small sec">
                Scan with your banking app, pay the amount above, then upload a screenshot of the
                receipt. Paying cash instead? Tell us on Instagram.
              </p>
            </div>
          ) : (
            <div className="note-box warn" role="status">
              <Icon name="alert" />
              <div className="small">
                <div className="strong">Ask us how to pay</div>
                <div className="sec">
                  Our payment QR isn&apos;t up yet. Message us on Instagram and we&apos;ll send it.
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  )
}

function ChargeRow({ charge, token }: { charge: StatusCharge; token: string }) {
  const queryClient = useQueryClient()
  const [isBusy, setIsBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const [label, tone] = CHARGE_STATE[charge.status]

  async function send(file: File | undefined) {
    if (!file) return
    setProblem(null)
    setIsBusy(true)
    try {
      const image = await toWebp(file)
      await uploadReceipt(token, charge.id, image.blob)
      await queryClient.invalidateQueries({ queryKey: ['enquiry-status', token] })
    } catch (err) {
      setProblem(err instanceof Error ? err.message : 'That receipt could not be sent.')
    } finally {
      setIsBusy(false)
    }
  }

  const buttonText = isBusy
    ? 'Sending…'
    : charge.status === 'unpaid'
      ? 'Upload receipt'
      : 'Replace receipt'
  return (
    <div className="stack" style={gap('6px')}>
      <div className="sum">
        <span>
          {charge.label} <span className={`tag ${tone}`}>{label}</span>
        </span>
        <span className="num">{formatRinggit(charge.amount)}</span>
      </div>
      {charge.status !== 'paid' && (
        <label
          className={`btn sm ${charge.status === 'unpaid' ? '' : 'ghost'}`}
          style={{ alignSelf: 'flex-start' }}
        >
          <Icon name={isBusy ? 'clock' : 'upload'} size={16} /> {buttonText}
          <input
            type="file"
            accept="image/*"
            className="sr-only"
            aria-label={`Receipt for ${charge.label}`}
            disabled={isBusy}
            onChange={(ev) => {
              void send(ev.target.files?.[0])
              ev.target.value = ''
            }}
          />
        </label>
      )}
      {problem && (
        <p className="small bad-text" role="alert">
          {problem}
        </p>
      )}
    </div>
  )
}

/** The address and arrival notes, which the database returns only while the booking is reserved (AC-08). */
export function AddressPanel({ address }: { address: NonNullable<EnquiryStatus['address']> }) {
  if (!address.text)
    return (
      <div className="note-box info" role="status">
        <Icon name="pin" />
        <div className="small">
          <div className="strong">You&apos;re booked</div>
          <div className="sec">
            Message us on Instagram for the studio address and how to get in.
          </div>
        </div>
      </div>
    )
  return (
    <div className="panel stack" style={gap('8px')}>
      <div className="label">Studio address</div>
      <p className="strong pre-line">{address.text}</p>
      {address.instructions && <p className="small sec pre-line">{address.instructions}</p>}
      {address.maps_url && (
        <a
          className="link"
          href={address.maps_url}
          target="_blank"
          rel="noopener noreferrer"
          style={{ alignSelf: 'flex-start' }}
        >
          Open in Maps
        </a>
      )}
      <p className="small muted">Please keep the address to yourselves.</p>
    </div>
  )
}
