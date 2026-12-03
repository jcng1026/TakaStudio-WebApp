import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { Icon } from '../../../components/Icon'
import { Sheet } from '../../../components/Sheet'
import { fromStudioInput, toStudioInput } from '../../../lib/dates'
import { gap } from '../../../lib/style'
import { formatRinggit } from '../../catalog/pricing'
import { useEnquirySetup } from '../../enquiry/queries'
import {
  type AdminEnquiry,
  approveEnquiry,
  type EnquiryDetail,
  fetchTemplates,
  type LineItem,
  rejectEnquiry,
} from './enquiriesApi'
import { defaultDeadline, dmUrl, fillTemplate } from './messages'

// Approve and reject (spec 2.3, AC-07, AC-08). After the decision the filled-in Instagram message is
// copied and the customer's DM opens; the buttons stay as a fallback when the browser blocks either.

interface SheetProps {
  enquiry: AdminEnquiry
  detail: EnquiryDetail
  link: string
  onClose: () => void
  /** Called once the decision is saved and the sheet closes. */
  onDone: () => Promise<void>
}

const DEFAULT_DEADLINE_HOURS = 48
const AMOUNT_RE = /^[-−]?\d{1,6}$/

interface ItemDraft {
  reason: string
  amount: string
}

function parseItems(items: ItemDraft[]): LineItem[] | null {
  const filled = items.filter((i) => i.reason.trim() || i.amount.trim())
  if (filled.some((i) => !i.reason.trim() || !AMOUNT_RE.test(i.amount.trim()))) return null
  return filled.map((i) => ({
    reason: i.reason.trim(),
    amount: Number(i.amount.trim().replace('−', '-')),
  }))
}

function useTemplates() {
  return useQuery({ queryKey: ['admin', 'message-templates'], queryFn: fetchTemplates })
}

function messageValues(e: AdminEnquiry, d: EnquiryDetail, link: string) {
  return {
    name: d.name,
    handle: e.ig_handle,
    startsAt: e.starts_at,
    endsAt: e.ends_at,
    statusLink: link,
  }
}

/** "Open DM" before a decision: copies the "received" message (spec 2.3) and opens the customer's DM. */
export function OpenDmLink({
  enquiry,
  detail,
  link,
}: Pick<SheetProps, 'enquiry' | 'detail' | 'link'>) {
  const templates = useTemplates()
  const message = fillTemplate(templates.data?.received ?? '', {
    ...messageValues(enquiry, detail, link),
    total: null,
    deadline: null,
  })
  function copy() {
    // Best effort: the DM still opens when the browser refuses the clipboard, and the message can be typed.
    if (message) navigator.clipboard.writeText(message).catch(() => undefined)
  }
  return (
    <a
      className="btn ghost sm d-only"
      href={dmUrl(enquiry.ig_handle)}
      target="_blank"
      rel="noopener noreferrer"
      onClick={copy}
      title="Copies the received message and opens the DM"
    >
      <Icon name="instagram" size={16} /> Open DM
    </a>
  )
}

/** Copies the message and opens the DM; returns whether the copy worked. */
async function sendViaInstagram(message: string, handle: string): Promise<boolean> {
  window.open(dmUrl(handle), '_blank', 'noopener')
  try {
    await navigator.clipboard.writeText(message)
    return true
  } catch {
    return false
  }
}

export function ApproveSheet(props: SheetProps) {
  const setup = useEnquirySetup()
  // The deadline default needs the configured hours, so the form waits for the settings.
  if (setup.isPending) return null
  const hours = setup.data?.settings.payment_deadline_hours ?? DEFAULT_DEADLINE_HOURS
  return <ApproveForm {...props} hours={hours} />
}

function ApproveForm({
  enquiry: e,
  detail: d,
  link,
  hours,
  onClose,
  onDone,
}: SheetProps & { hours: number }) {
  const templates = useTemplates()
  const [items, setItems] = useState<ItemDraft[]>([])
  const [deadline, setDeadline] = useState(() => toStudioInput(defaultDeadline(new Date(), hours)))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [sent, setSent] = useState<{ message: string; copied: boolean } | null>(null)

  const parsed = parseItems(items)
  const total = e.quote.total + (parsed ?? []).reduce((sum, i) => sum + i.amount, 0)
  const deadlineIso = deadline ? fromStudioInput(deadline) : null
  const message = fillTemplate(templates.data?.approved ?? '', {
    ...messageValues(e, d, link),
    total,
    deadline: deadlineIso,
  })

  const setItem = (index: number, change: Partial<ItemDraft>) =>
    setItems(items.map((item, i) => (i === index ? { ...item, ...change } : item)))

  async function approve() {
    setError(null)
    if (!parsed)
      return setError('Each line item needs a reason and a whole ringgit amount, like 20 or -10.')
    if (!deadlineIso) return setError('Set the payment deadline.')
    setBusy(true)
    try {
      await approveEnquiry(e, parsed, deadlineIso)
      setSent({ message, copied: await sendViaInstagram(message, e.ig_handle) })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong.')
    }
    setBusy(false)
  }

  if (sent) return <SentSheet title="Approved" handle={e.ig_handle} {...sent} onDone={onDone} />
  return (
    <Sheet
      label={`Approve @${e.ig_handle}`}
      heading={<h2 className="display h3">Approve @{e.ig_handle}</h2>}
      onClose={onClose}
    >
      <div className="stack" style={gap('4px')}>
        {e.quote.lines.map((line, i) => (
          <div key={i} className="sum">
            <span className="sec">{line.label}</span>
            <span className="num">{formatRinggit(line.amount)}</span>
          </div>
        ))}
        {items.map((item, i) => (
          <div key={i} className="row" style={{ ...gap('8px'), padding: '4px 0' }}>
            <div className="input grow" style={{ minHeight: 38 }}>
              <input
                aria-label={`Line ${i + 1} reason`}
                placeholder="Reason, e.g. Smoke machine refill"
                maxLength={80}
                value={item.reason}
                onChange={(ev) => setItem(i, { reason: ev.target.value })}
              />
            </div>
            <div className="input num" style={{ minHeight: 38, width: 96 }}>
              <input
                aria-label={`Line ${i + 1} amount in ringgit`}
                placeholder="RM"
                inputMode="numeric"
                value={item.amount}
                onChange={(ev) => setItem(i, { amount: ev.target.value })}
              />
            </div>
            <button
              type="button"
              className="iconbtn"
              aria-label={`Remove line ${i + 1}`}
              onClick={() => setItems(items.filter((_, j) => j !== i))}
            >
              <Icon name="trash" size={16} />
            </button>
          </div>
        ))}
        {items.length < 20 && (
          <button
            type="button"
            className="link small row"
            style={{ ...gap('4px'), padding: '6px 0', alignSelf: 'flex-start' }}
            onClick={() => setItems([...items, { reason: '', amount: '' }])}
          >
            <Icon name="plus" size={14} /> Add line
          </button>
        )}
        <div className="sum total">
          <span>Total</span>
          <span className="num">{formatRinggit(total)}</span>
        </div>
      </div>
      <label className="field">
        <span>Pay by</span>
        <div className="input">
          <input
            type="datetime-local"
            step={1800}
            value={deadline}
            onChange={(ev) => setDeadline(ev.target.value)}
          />
        </div>
        <small>Malaysia time. Default: {hours} hours from now.</small>
      </label>
      <MessagePreview message={message} template="Approved" />
      {error && (
        <p className="small bad-text" role="alert">
          {error}
        </p>
      )}
      <button
        type="button"
        className="btn block"
        disabled={busy || !templates.data}
        onClick={() => void approve()}
      >
        <Icon name="instagram" size={16} />{' '}
        {busy ? 'Approving…' : 'Approve, copy message and open DM'}
      </button>
    </Sheet>
  )
}

export function RejectSheet({ enquiry: e, detail: d, link, onClose, onDone }: SheetProps) {
  const templates = useTemplates()
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [sent, setSent] = useState<{ message: string; copied: boolean } | null>(null)
  const message = fillTemplate(templates.data?.rejected ?? '', {
    ...messageValues(e, d, link),
    total: null,
    deadline: null,
  })

  async function reject() {
    setError(null)
    if (!reason.trim())
      return setError('Write a reason. The customer sees it on their status page.')
    setBusy(true)
    try {
      await rejectEnquiry(e, reason)
      setSent({ message, copied: await sendViaInstagram(message, e.ig_handle) })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong.')
    }
    setBusy(false)
  }

  if (sent) return <SentSheet title="Rejected" handle={e.ig_handle} {...sent} onDone={onDone} />
  return (
    <Sheet
      label={`Reject @${e.ig_handle}`}
      heading={<h2 className="display h3">Reject @{e.ig_handle}</h2>}
      onClose={onClose}
    >
      <label className="field">
        <span>Reason</span>
        <div className="input area">
          <textarea
            rows={3}
            maxLength={1000}
            placeholder="e.g. That time was just booked. Thursday 18:00 is still free."
            value={reason}
            onChange={(ev) => setReason(ev.target.value)}
          />
        </div>
        <small>Shown on the customer&apos;s status page.</small>
      </label>
      <MessagePreview message={message} template="Not approved" />
      {error && (
        <p className="small bad-text" role="alert">
          {error}
        </p>
      )}
      <button
        type="button"
        className="btn danger block"
        disabled={busy || !templates.data}
        onClick={() => void reject()}
      >
        <Icon name="instagram" size={16} />{' '}
        {busy ? 'Rejecting…' : 'Reject, copy message and open DM'}
      </button>
    </Sheet>
  )
}

function MessagePreview({ message, template }: { message: string; template: string }) {
  return (
    <div className="field">
      <span>Message to send on Instagram</span>
      <div className="input area small sec pre-line" style={{ lineHeight: 1.5 }}>
        {message}
      </div>
      <small>Template: {template} · never includes the address</small>
    </div>
  )
}

function SentSheet({
  title,
  handle,
  message,
  copied,
  onDone,
}: {
  title: string
  handle: string
  message: string
  copied: boolean
  onDone: () => Promise<void>
}) {
  const [copiedAgain, setCopiedAgain] = useState(false)
  const close = () => void onDone()
  async function copy() {
    await navigator.clipboard.writeText(message)
    setCopiedAgain(true)
  }
  return (
    <Sheet label={title} heading={<h2 className="display h3">{title}</h2>} onClose={close}>
      <p className="small sec" role="status">
        {copied || copiedAgain
          ? 'The message is copied. Paste it into the Instagram DM.'
          : 'Copy the message, then paste it into the Instagram DM.'}
      </p>
      <div className="input area small sec pre-line" style={{ lineHeight: 1.5 }}>
        {message}
      </div>
      <div className="row wrapr" style={gap('8px')}>
        <button type="button" className="btn quiet sm" onClick={() => void copy()}>
          <Icon name="copy" size={16} /> {copiedAgain ? 'Copied' : 'Copy message'}
        </button>
        <a className="btn ghost sm" href={dmUrl(handle)} target="_blank" rel="noopener noreferrer">
          <Icon name="instagram" size={16} /> Open DM
        </a>
      </div>
      <button type="button" className="btn block" onClick={close}>
        Done
      </button>
    </Sheet>
  )
}
