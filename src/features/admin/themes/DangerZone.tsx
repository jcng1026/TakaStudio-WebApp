import { useState } from 'react'
import { useNavigate } from 'react-router'
import { Icon } from '../../../components/Icon'
import { gap } from '../../../lib/style'
import { deleteThemeForever, type EditableTheme, setLifecycle } from './adminThemesApi'

interface DangerZoneProps {
  theme: EditableTheme
  isOwner: boolean
  onChanged: () => Promise<unknown>
}

/** Disable, bin and restore (any admin); delete forever (Owner only, spec 1.5.5 and AC-14, AC-16). */
export function DangerZone({ theme, isOwner, onChanged }: DangerZoneProps) {
  const navigate = useNavigate()
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const binned = theme.deleted_at !== null

  async function run(task: () => Promise<void>) {
    setBusy(true)
    setMessage(null)
    try {
      await task()
    } catch (e) {
      setMessage(e instanceof Error ? e.message : 'Something went wrong.')
    }
    await onChanged()
    setBusy(false)
  }

  const toggleDisabled = () =>
    run(() => setLifecycle(theme.id, theme.version, { is_disabled: !theme.is_disabled }))
  const toggleBin = () =>
    run(() =>
      setLifecycle(theme.id, theme.version, {
        deleted_at: binned ? null : new Date().toISOString(),
      }),
    )
  const deleteForever = () => {
    if (!window.confirm(`Delete "${theme.title}" and its photos forever? This cannot be undone.`))
      return
    setBusy(true)
    deleteThemeForever(theme.id)
      .then(() => navigate('/admin/themes', { replace: true }))
      .catch((e: unknown) => {
        setMessage(e instanceof Error ? e.message : 'Something went wrong.')
        setBusy(false)
      })
  }

  return (
    <section
      className="panel stack danger-zone"
      style={gap('12px')}
      aria-labelledby="danger-heading"
    >
      <span className="strong" id="danger-heading">
        Danger zone
      </span>
      <Row
        title={theme.is_disabled ? 'Enable' : 'Disable'}
        text={
          theme.is_disabled
            ? 'Show it on the site again.'
            : 'Hide it from the public. Reservations are kept.'
        }
      >
        <button type="button" className="btn sm quiet" disabled={busy} onClick={toggleDisabled}>
          {theme.is_disabled ? 'Enable' : 'Disable'}
        </button>
      </Row>
      <Row
        title={binned ? 'Restore from the bin' : 'Move to bin'}
        text={binned ? 'Bring it back.' : 'Hidden, and can be restored later.'}
      >
        <button type="button" className="btn sm quiet" disabled={busy} onClick={toggleBin}>
          <Icon name={binned ? 'restore' : 'trash'} size={16} />{' '}
          {binned ? 'Restore' : 'Move to bin'}
        </button>
      </Row>
      <Row
        title="Delete forever"
        text={isOwner ? 'Removes the theme and its photos.' : 'Only the Owner can do this.'}
        owner
      >
        <button
          type="button"
          className={`btn sm ${isOwner ? 'danger' : 'dis'}`}
          disabled={busy || !isOwner}
          onClick={deleteForever}
        >
          Delete forever
        </button>
      </Row>
      {message && (
        <p className="small bad-text" role="alert">
          {message}
        </p>
      )}
    </section>
  )
}

function Row({
  title,
  text,
  owner,
  children,
}: {
  title: string
  text: string
  owner?: boolean
  children: React.ReactNode
}) {
  return (
    <div className="row spread wrapr" style={gap('12px')}>
      <div className="small">
        <div>
          {title} {owner && <span className="tag">Owner</span>}
        </div>
        <div className="sec">{text}</div>
      </div>
      {children}
    </div>
  )
}
