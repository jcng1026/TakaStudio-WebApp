import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { Icon } from '../../../components/Icon'
import { LoadState } from '../../../components/PageShell'
import { StatusDot } from '../../../components/StatusDot'
import { formatDay, formatTime } from '../../../lib/dates'
import { gap } from '../../../lib/style'
import { formatRinggit } from '../../catalog/pricing'
import { AdminTopBar } from '../AdminLayout'
import {
  type AdminEnquiry,
  type EnquiryGroup,
  expireOverdue,
  fetchEnquiries,
  fetchGroupCounts,
  fetchSetupStatus,
} from './enquiriesApi'
import { ENQUIRY_STATUS } from './messages'

const GROUPS: { id: EnquiryGroup; label: string }[] = [
  { id: 'review', label: 'To review' },
  { id: 'check', label: 'To check' },
  { id: 'approved', label: 'Approved' },
  { id: 'reserved', label: 'Reserved' },
  { id: 'closed', label: 'Closed' },
]

function isGroup(value: string | null): value is EnquiryGroup {
  return GROUPS.some((g) => g.id === value)
}

/** Enquiries by stage, with overlap and returning-customer flags (spec 2.3 admin, AC-06, EC-04). */
export function AdminEnquiriesPage() {
  const [params, setParams] = useSearchParams()
  const tab = params.get('tab')
  const group: EnquiryGroup = isGroup(tab) ? tab : 'review'
  const enquiries = useQuery({
    queryKey: ['admin', 'enquiries', group],
    queryFn: () => fetchEnquiries(group),
  })
  const counts = useQuery({ queryKey: ['admin', 'enquiries', 'counts'], queryFn: fetchGroupCounts })

  return (
    <>
      <AdminTopBar title="Enquiries" />
      <div className="abody stack" style={gap('16px')}>
        <SetupWarning />
        <div className="chips" role="tablist" aria-label="Enquiry stage">
          {GROUPS.map((g) => (
            <button
              key={g.id}
              type="button"
              role="tab"
              aria-selected={g.id === group}
              className={`chip ${g.id === group ? 'on' : ''}`}
              onClick={() => setParams(g.id === 'review' ? {} : { tab: g.id }, { replace: true })}
            >
              {g.label}
              {counts.data && g.id !== 'closed' && <span className="n">{counts.data[g.id]}</span>}
            </button>
          ))}
        </div>
        {group === 'approved' && <ExpireNow />}
        {!enquiries.data ? (
          <LoadState isError={enquiries.isError} />
        ) : enquiries.data.length === 0 ? (
          <p className="sec">Nothing here.</p>
        ) : (
          <>
            <EnquiryTable enquiries={enquiries.data} />
            <EnquiryCards enquiries={enquiries.data} />
          </>
        )}
      </div>
    </>
  )
}

/** Approval still works without these, but customers are told to ask the studio instead (EC-04). */
function SetupWarning() {
  const setup = useQuery({ queryKey: ['admin', 'setup-status'], queryFn: fetchSetupStatus })
  if (!setup.data) return null
  const missing = [
    !setup.data.payment_qr && 'the payment QR',
    !setup.data.address && 'the studio address',
  ].filter(Boolean)
  if (missing.length === 0) return null
  return (
    <div className="note-box warn" role="status">
      <Icon name="alert" />
      <div className="small">
        <div className="strong">Set up {missing.join(' and ')}</div>
        <div className="sec">
          Until then customers are asked to message the studio. See the Phase 3 steps in
          docs/SETUP.md.
        </div>
      </div>
    </div>
  )
}

/** Expiry runs every minute; this runs it now, for when the job is late (FMEA). */
function ExpireNow() {
  const queryClient = useQueryClient()
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState<string | null>(null)
  async function run() {
    setBusy(true)
    try {
      const count = await expireOverdue()
      setResult(
        count === 0
          ? 'Nothing was overdue.'
          : `${count} enquir${count === 1 ? 'y' : 'ies'} expired.`,
      )
      await queryClient.invalidateQueries({ queryKey: ['admin', 'enquiries'] })
    } catch (err) {
      setResult(err instanceof Error ? err.message : 'Something went wrong.')
    }
    setBusy(false)
  }
  return (
    <div className="row wrapr" style={gap('10px')}>
      <button type="button" className="btn quiet sm" disabled={busy} onClick={() => void run()}>
        <Icon name="clock" size={16} /> {busy ? 'Checking…' : 'Expire overdue now'}
      </button>
      {result && (
        <span className="small sec" role="status">
          {result}
        </span>
      )}
    </div>
  )
}

function themesText(e: AdminEnquiry): string {
  return e.enquiry_themes.map((t) => t.theme.title).join(', ')
}

function price(e: AdminEnquiry): string {
  return formatRinggit(e.total ?? e.quote.total)
}

function Flags({ e }: { e: AdminEnquiry }) {
  return (
    <>
      {(e.returning_count ?? 0) > 0 && <span className="tag accent">Returning</span>}
      {(e.overlap_count ?? 0) > 0 && (
        <span className="tag warn">
          Overlaps {e.overlap_count} other{e.overlap_count === 1 ? '' : 's'}
        </span>
      )}
    </>
  )
}

function EnquiryTable({ enquiries }: { enquiries: AdminEnquiry[] }) {
  return (
    <div className="panel flush d-only">
      <table className="table">
        <thead>
          <tr>
            <th>Status</th>
            <th>Customer</th>
            <th>Themes</th>
            <th>When</th>
            <th>Package</th>
            <th className="r">Price</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {enquiries.map((e) => (
            <tr key={e.id}>
              <td>
                <StatusDot {...ENQUIRY_STATUS[e.status]} />
              </td>
              <td>
                <Link className="strong" to={`/admin/enquiries/${e.id}`}>
                  @{e.ig_handle}
                </Link>
              </td>
              <td className="sec">{themesText(e)}</td>
              <td className="num">
                {formatDay(e.starts_at)}{' '}
                <span className="sec">
                  {formatTime(e.starts_at)}–{formatTime(e.ends_at)}
                </span>
              </td>
              <td className="sec">{e.package.name}</td>
              <td className="r num">{price(e)}</td>
              <td>
                <div className="row wrapr" style={gap('6px')}>
                  <Flags e={e} />
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function EnquiryCards({ enquiries }: { enquiries: AdminEnquiry[] }) {
  return (
    <ul className="p-only list" aria-label="Enquiries">
      {enquiries.map((e) => (
        <li key={e.id}>
          <Link
            to={`/admin/enquiries/${e.id}`}
            className="stack"
            style={{ ...gap('6px'), textDecoration: 'none', display: 'flex' }}
          >
            <div className="row spread">
              <StatusDot {...ENQUIRY_STATUS[e.status]} />
              <span className="num strong">{price(e)}</span>
            </div>
            <div className="row wrapr" style={gap('8px')}>
              <span className="strong">@{e.ig_handle}</span>
              <Flags e={e} />
            </div>
            <div className="small sec">
              {themesText(e)} · {e.package.name}
              <br />
              <span className="num">
                {formatDay(e.starts_at)}, {formatTime(e.starts_at)}–{formatTime(e.ends_at)}
              </span>
            </div>
          </Link>
        </li>
      ))}
    </ul>
  )
}
