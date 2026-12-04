import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Link } from 'react-router'
import { Icon } from '../../../components/Icon'
import { LoadState } from '../../../components/PageShell'
import { StatusDot } from '../../../components/StatusDot'
import { formatDate, formatTime, studioDate } from '../../../lib/dates'
import { gap } from '../../../lib/style'
import type { Theme } from '../../catalog/api'
import { usePackages, useThemes } from '../../catalog/queries'
import { useStudioSettings } from '../../calendar/availabilityApi'
import { AdminTopBar } from '../AdminLayout'
import { useTemplates } from '../enquiries/enquiriesApi'
import { fillLinkTemplate, sendViaInstagram } from '../enquiries/messages'
import {
  deleteLink,
  fetchLinks,
  linkState,
  linkUrl,
  type LinkRow,
  type LinkState,
} from './linksApi'
import { NewLinkForm, type LinkSummary } from './NewLinkForm'

// Direct enquiry and reservation links (spec 1.5.5, AC-11, AC-12): make a link for a customer, copy the
// message that goes with it into their DM, and see which links were opened, used or expired.

const STATE_LABEL: Record<LinkState, { tone: 'st-ok' | 'st-info' | 'st-warn' | ''; text: string }> =
  {
    used: { tone: 'st-ok', text: 'Used' },
    opened: { tone: 'st-info', text: 'Opened' },
    open: { tone: 'st-warn', text: 'Not opened' },
    expired: { tone: '', text: 'Expired' },
  }

export function AdminLinksPage() {
  const themes = useThemes()
  const packages = usePackages()
  const settings = useStudioSettings()
  const links = useQuery({ queryKey: ['admin', 'links'], queryFn: fetchLinks })
  const queryClient = useQueryClient()
  const [ready, setReady] = useState<LinkSummary | null>(null)

  if (!themes.data || !packages.data || !settings.data)
    return (
      <>
        <AdminTopBar title="Direct links" />
        <LoadState isError={themes.isError || packages.isError || settings.isError} />
      </>
    )

  return (
    <>
      <AdminTopBar title="Direct links" />
      <div className="abody">
        <div className="cols c2">
          <NewLinkForm
            themes={themes.data}
            packages={packages.data}
            settings={settings.data}
            onCreated={(link) => {
              setReady(link)
              void queryClient.invalidateQueries({ queryKey: ['admin', 'links'] })
            }}
          />
          <div className="stack" style={{ ...gap('16px'), alignSelf: 'start' }}>
            {ready && <LinkReady link={ready} />}
            {!links.data ? (
              <LoadState isError={links.isError} />
            ) : (
              <LinkTable
                links={links.data}
                themes={themes.data}
                onChange={() => queryClient.invalidateQueries({ queryKey: ['admin', 'links'] })}
              />
            )}
          </div>
        </div>
      </div>
    </>
  )
}

async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    return false
  }
}

function LinkReady({ link }: { link: LinkSummary }) {
  const templates = useTemplates()
  const [note, setNote] = useState<string | null>(null)
  const url = linkUrl(window.location.origin, link)
  const body = templates.data?.[link.kind === 'enquiry' ? 'enquiry_link' : 'reservation_link'] ?? ''
  const message = fillLinkTemplate(body, {
    themes: link.themes,
    startsAt: link.startsAt,
    endsAt: link.endsAt,
    total: link.total,
    expiresAt: link.expires_at,
    link: url,
  })

  async function sendMessage() {
    const isCopied = link.handle
      ? await sendViaInstagram(message, link.handle)
      : await copyText(message)
    setNote(isCopied ? 'Message copied. Paste it into the DM.' : 'Copy the message below by hand.')
  }
  async function copyLink() {
    setNote((await copyText(url)) ? 'Link copied.' : 'Copy the link below by hand.')
  }

  return (
    <div className="panel stack" style={{ ...gap('10px'), borderColor: 'var(--accent)' }}>
      <div className="label">Link ready</div>
      <div className="input mono small" style={{ wordBreak: 'break-all', padding: '10px 12px' }}>
        {url}
      </div>
      <div className="row wrapr" style={gap('8px')}>
        <button type="button" className="btn sm" onClick={() => void sendMessage()}>
          <Icon name={link.handle ? 'instagram' : 'copy'} size={16} />
          {link.handle ? 'Copy message and open DM' : 'Copy message'}
        </button>
        <button type="button" className="btn sm quiet" onClick={() => void copyLink()}>
          <Icon name="copy" size={16} /> Copy link
        </button>
      </div>
      {note && (
        <p className="small sec" role="status">
          {note}
        </p>
      )}
      <p className="small muted" style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>
        {message}
      </p>
    </div>
  )
}

function LinkTable({
  links,
  themes,
  onChange,
}: {
  links: LinkRow[]
  themes: Theme[]
  onChange: () => Promise<void>
}) {
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const title = (id: string) => themes.find((t) => t.id === id)?.title ?? 'Theme'

  async function withdraw(link: LinkRow) {
    setBusy(link.id)
    setError(null)
    try {
      await deleteLink(link.id)
      await onChange()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong.')
    } finally {
      setBusy(null)
    }
  }

  if (links.length === 0) return <p className="small sec">No links yet.</p>
  return (
    <div className="panel flush" style={{ overflowX: 'auto' }}>
      {error && (
        <p className="small bad-text" role="alert" style={{ padding: '10px 14px 0' }}>
          {error}
        </p>
      )}
      <table className="table small">
        <thead>
          <tr>
            <th>Link</th>
            <th>For</th>
            <th>Status</th>
            <th>
              <span className="sr-only">Actions</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {links.map((l) => {
            const state = linkState(l)
            const label = STATE_LABEL[state]
            const themeText =
              l.theme_ids.length > 2
                ? `${l.theme_ids.length} themes`
                : l.theme_ids.map(title).join(', ')
            return (
              <tr key={l.id}>
                <td>
                  {l.kind === 'enquiry' ? 'Enquiry' : 'Reservation'}
                  <div className="mono muted">
                    {themeText} ·{' '}
                    {formatDate(studioDate(new Date(l.starts_at)), { withYear: false })}{' '}
                    {formatTime(l.starts_at)}
                  </div>
                </td>
                <td>{l.ig_handle ? `@${l.ig_handle}` : '—'}</td>
                <td>
                  {state === 'used' && l.enquiry_id ? (
                    <Link to={`/admin/enquiries/${l.enquiry_id}`}>
                      <StatusDot {...label} />
                    </Link>
                  ) : (
                    <StatusDot {...label} />
                  )}
                </td>
                <td className="r">
                  {state !== 'used' && (
                    <button
                      type="button"
                      className="btn sm quiet"
                      disabled={busy === l.id}
                      onClick={() => void withdraw(l)}
                    >
                      {state === 'expired' ? 'Remove' : 'Withdraw'}
                    </button>
                  )}
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
