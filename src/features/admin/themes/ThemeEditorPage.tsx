import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { Icon } from '../../../components/Icon'
import { LoadState } from '../../../components/PageShell'
import { gap } from '../../../lib/style'
import type { Package } from '../../catalog/api'
import { usePackages } from '../../catalog/queries'
import { useAdminStatus } from '../auth/adminAuth'
import { AdminTopBar } from '../AdminLayout'
import {
  createTheme,
  type EditableTheme,
  fetchEditableTheme,
  nextSetNumber,
  type Override,
  themeFormSchema,
  saveTheme,
} from './adminThemesApi'
import { DangerZone } from './DangerZone'
import { PhotoManager } from './PhotoManager'

type PriceInputs = Record<
  string,
  { adult: string; student: string; adultHour: string; studentHour: string }
>

interface Draft {
  title: string
  slug: string
  set_no: string
  description: string
  props: string
  tags: string
  available_from: string
  available_to: string
  setup_buffer_minutes: string
  teardown_buffer_minutes: string
  prices: PriceInputs
}

const slugify = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60)
const lines = (s: string) =>
  s
    .split('\n')
    .map((x) => x.trim())
    .filter(Boolean)
const num = (s: string) => (s.trim() === '' ? null : Number(s))

function toDraft(theme: EditableTheme | null, setNo: number): Draft {
  const prices: PriceInputs = {}
  for (const o of theme?.theme_price_overrides ?? []) {
    prices[o.package_id] = {
      adult: String(o.adult_price),
      student: String(o.student_price),
      adultHour: o.adult_extra_hour == null ? '' : String(o.adult_extra_hour),
      studentHour: o.student_extra_hour == null ? '' : String(o.student_extra_hour),
    }
  }
  return {
    title: theme?.title ?? '',
    slug: theme?.slug ?? '',
    set_no: String(theme?.set_no ?? setNo),
    description: theme?.description ?? '',
    props: (theme?.props ?? []).join('\n'),
    tags: (theme?.tags ?? []).join('\n'),
    available_from: theme?.available_from ?? '',
    available_to: theme?.available_to ?? '',
    setup_buffer_minutes: String(theme?.setup_buffer_minutes ?? 0),
    teardown_buffer_minutes: String(theme?.teardown_buffer_minutes ?? 0),
    prices,
  }
}

/** Price rows the admin filled in. Both adult and student are needed for a row to count. */
function toOverrides(prices: PriceInputs): Override[] | string {
  const out: Override[] = []
  for (const [package_id, p] of Object.entries(prices)) {
    if (!p.adult.trim() && !p.student.trim()) continue
    const values = [num(p.adult), num(p.student), num(p.adultHour), num(p.studentHour)]
    if (values[0] == null || values[1] == null)
      return 'Fill in both the adult and student price, or leave both empty.'
    if (values.some((v) => v != null && (!Number.isInteger(v) || v < 0)))
      return 'Prices are whole ringgit.'
    out.push({
      package_id,
      adult_price: values[0],
      student_price: values[1],
      adult_extra_hour: values[2],
      student_extra_hour: values[3],
    })
  }
  return out
}

export function ThemeEditorPage() {
  const { id = 'new' } = useParams()
  const isNew = id === 'new'
  const theme = useQuery({
    queryKey: ['admin', 'theme', id],
    queryFn: () => fetchEditableTheme(id),
    enabled: !isNew,
  })
  const setNo = useQuery({
    queryKey: ['admin', 'next-set'],
    queryFn: nextSetNumber,
    enabled: isNew,
  })
  const packages = usePackages()
  const status = useAdminStatus()

  const ready = (isNew ? setNo.data !== undefined : theme.data) && packages.data
  if (!ready) {
    return (
      <>
        <AdminTopBar title={isNew ? 'New theme' : 'Edit theme'} />
        <LoadState isError={theme.isError || setNo.isError || packages.isError} />
      </>
    )
  }
  return (
    <Editor
      key={`${id}-${theme.data?.version ?? 0}`}
      theme={isNew ? null : theme.data!}
      setNo={setNo.data ?? 1}
      packages={packages.data!}
      isOwner={status.data?.role === 'owner'}
      reload={() => theme.refetch()}
    />
  )
}

interface EditorProps {
  theme: EditableTheme | null
  setNo: number
  packages: Package[]
  isOwner: boolean
  reload: () => Promise<unknown>
}

function Editor({ theme, setNo, packages, isOwner, reload }: EditorProps) {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [draft, setDraft] = useState<Draft>(() => toDraft(theme, setNo))
  const [slugTouched, setSlugTouched] = useState(Boolean(theme))
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null)
  const set = <K extends keyof Draft>(key: K, value: Draft[K]) =>
    setDraft((d) => ({ ...d, [key]: value }))

  // The link name follows the title until the admin edits it.
  const slug = slugTouched ? draft.slug : slugify(draft.title)

  async function refreshAll() {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['admin'] }),
      queryClient.invalidateQueries({ queryKey: ['themes'] }),
    ])
    await reload()
  }

  async function onSave(e: React.FormEvent) {
    e.preventDefault()
    const parsed = themeFormSchema.safeParse({
      title: draft.title,
      slug,
      set_no: Number(draft.set_no),
      description: draft.description,
      props: lines(draft.props),
      tags: lines(draft.tags),
      available_from: draft.available_from || null,
      available_to: draft.available_to || null,
      setup_buffer_minutes: Number(draft.setup_buffer_minutes),
      teardown_buffer_minutes: Number(draft.teardown_buffer_minutes),
    })
    const overrides = toOverrides(draft.prices)
    if (!parsed.success) return setMessage({ ok: false, text: parsed.error.issues[0].message })
    if (typeof overrides === 'string') return setMessage({ ok: false, text: overrides })

    setBusy(true)
    setMessage(null)
    try {
      // A new theme starts at version 1; details and prices then save together in one transaction.
      const themeId = theme ? theme.id : await createTheme(parsed.data)
      await saveTheme(themeId, theme ? theme.version : 1, parsed.data, overrides)
      await refreshAll()
      if (!theme) navigate(`/admin/themes/${themeId}`, { replace: true })
      else setMessage({ ok: true, text: 'Saved.' })
    } catch (err) {
      setMessage({ ok: false, text: err instanceof Error ? err.message : 'Could not save.' })
    }
    setBusy(false)
  }

  const priceRow = (p: Package) => {
    const value = draft.prices[p.id] ?? { adult: '', student: '', adultHour: '', studentHour: '' }
    const change = (field: keyof typeof value, v: string) =>
      set('prices', { ...draft.prices, [p.id]: { ...value, [field]: v.replace(/[^\d]/g, '') } })
    const box = (field: keyof typeof value, placeholder: number | null, label: string) => (
      <div className="input num price-input">
        <input
          inputMode="numeric"
          aria-label={`${p.name} ${label}`}
          placeholder={placeholder == null ? '' : String(placeholder)}
          value={value[field]}
          onChange={(e) => change(field, e.target.value)}
        />
      </div>
    )
    return (
      <tr key={p.id}>
        <td>{p.name}</td>
        <td>{box('adult', p.adult_price, 'adult price')}</td>
        <td>{box('student', p.student_price, 'student price')}</td>
        {p.duration_hours == null ? (
          <td className="small">
            {box('adultHour', p.adult_extra_hour, 'adult extra hour')}
            {box('studentHour', p.student_extra_hour, 'student extra hour')}
          </td>
        ) : (
          <td />
        )}
      </tr>
    )
  }

  return (
    <>
      <AdminTopBar
        title={theme ? `Edit ${theme.title}` : 'New theme'}
        actions={
          theme && (
            <Link
              className="iconbtn"
              to={`/themes/${theme.slug}`}
              target="_blank"
              aria-label="View on the site"
            >
              <Icon name="external" size={18} />
            </Link>
          )
        }
      />
      <div className="abody stack" style={gap('24px')}>
        <Link className="link small" to="/admin/themes">
          ← All themes
        </Link>
        {theme && (
          <PhotoManager themeId={theme.id} photos={theme.theme_photos} onChanged={refreshAll} />
        )}
        <form className="stack" style={gap('24px')} onSubmit={onSave} noValidate>
          <section className="stack" style={gap('14px')} aria-label="Details">
            <span className="strong">Details</span>
            <Field label="Title">
              <input required value={draft.title} onChange={(e) => set('title', e.target.value)} />
            </Field>
            <div className="cols c2" style={{ gap: 12 }}>
              <Field label="Link name" hint={`/themes/${slug || '…'}`}>
                <input
                  value={slug}
                  onChange={(e) => (setSlugTouched(true), set('slug', e.target.value))}
                />
              </Field>
              <Field label="Set number">
                <input
                  inputMode="numeric"
                  value={draft.set_no}
                  onChange={(e) => set('set_no', e.target.value.replace(/\D/g, ''))}
                />
              </Field>
            </div>
            <Field label="Description" area>
              <textarea
                rows={4}
                value={draft.description}
                onChange={(e) => set('description', e.target.value)}
              />
            </Field>
            <div className="cols c2" style={{ gap: 12 }}>
              <Field label="Props (one per line)" area>
                <textarea
                  rows={5}
                  value={draft.props}
                  onChange={(e) => set('props', e.target.value)}
                />
              </Field>
              <Field label="Tags (one per line)" area>
                <textarea
                  rows={5}
                  value={draft.tags}
                  onChange={(e) => set('tags', e.target.value)}
                />
              </Field>
            </div>
          </section>
          <section className="stack" style={gap('14px')} aria-label="Availability">
            <span className="strong">Availability</span>
            <div className="cols c2" style={{ gap: 12 }}>
              <Field label="Available from" hint="Empty: open now">
                <input
                  type="date"
                  value={draft.available_from}
                  onChange={(e) => set('available_from', e.target.value)}
                />
              </Field>
              <Field label="Until" hint="Empty: open-ended. Shown as Ended after this date">
                <input
                  type="date"
                  value={draft.available_to}
                  onChange={(e) => set('available_to', e.target.value)}
                />
              </Field>
              <Field label="Setup before (minutes)">
                <input
                  inputMode="numeric"
                  value={draft.setup_buffer_minutes}
                  onChange={(e) => set('setup_buffer_minutes', e.target.value.replace(/\D/g, ''))}
                />
              </Field>
              <Field label="Teardown after (minutes)">
                <input
                  inputMode="numeric"
                  value={draft.teardown_buffer_minutes}
                  onChange={(e) =>
                    set('teardown_buffer_minutes', e.target.value.replace(/\D/g, ''))
                  }
                />
              </Field>
            </div>
          </section>
          <section className="stack" style={gap('10px')} aria-label="Own prices">
            <span className="strong">Own prices</span>
            <div className="scrollx">
              <table className="table small">
                <thead>
                  <tr>
                    <th>Package</th>
                    <th>Adult</th>
                    <th>Student</th>
                    <th>Extra hour (adult, student)</th>
                  </tr>
                </thead>
                <tbody>{packages.map(priceRow)}</tbody>
              </table>
            </div>
            <p className="small muted">Empty fields use the standard price shown in grey.</p>
          </section>
          {message && (
            <p
              className={`small ${message.ok ? 'ok-note' : 'bad-text'}`}
              role={message.ok ? 'status' : 'alert'}
            >
              {message.text}
            </p>
          )}
          <div className="row" style={gap('12px')}>
            <button className="btn" type="submit" disabled={busy}>
              {busy ? 'Saving…' : theme ? 'Save changes' : 'Create theme'}
            </button>
            {!theme && <span className="small muted">Add photos after the theme is created.</span>}
          </div>
        </form>
        {theme && <DangerZone theme={theme} isOwner={isOwner} onChanged={refreshAll} />}
      </div>
    </>
  )
}

function Field({
  label,
  hint,
  area,
  children,
}: {
  label: string
  hint?: string
  area?: boolean
  children: React.ReactNode
}) {
  return (
    <label className="field">
      <span>{label}</span>
      <div className={`input ${area ? 'area' : ''}`}>{children}</div>
      {hint && <small>{hint}</small>}
    </label>
  )
}
