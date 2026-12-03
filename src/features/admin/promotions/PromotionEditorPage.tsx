import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { Icon } from '../../../components/Icon'
import { LoadState } from '../../../components/PageShell'
import { Photo } from '../../../components/Photo'
import { gap } from '../../../lib/style'
import { AdminTopBar } from '../AdminLayout'
import { Field } from '../Field'
import {
  type AdminPromotion,
  createPromotion,
  deletePromotion,
  fetchAllPromotions,
  fetchPromotion,
  promotionFormSchema,
  replacePoster,
  updatePromotion,
} from './promotionsApi'

export function PromotionEditorPage() {
  const { id = 'new' } = useParams()
  const isNew = id === 'new'
  const promotion = useQuery({
    queryKey: ['admin', 'promotion', id],
    queryFn: () => fetchPromotion(id),
    enabled: !isNew,
  })
  const all = useQuery({
    queryKey: ['admin', 'promotions'],
    queryFn: fetchAllPromotions,
    enabled: isNew,
  })
  const ready = isNew ? all.data : promotion.data
  if (!ready) {
    return (
      <>
        <AdminTopBar title={isNew ? 'New promotion' : 'Edit promotion'} />
        <LoadState isError={promotion.isError || all.isError} />
      </>
    )
  }
  return (
    <Editor
      key={id}
      promotion={isNew ? null : promotion.data!}
      nextSort={(all.data?.length ?? 0) + 1}
      reload={() => promotion.refetch()}
    />
  )
}

function Editor({
  promotion,
  nextSort,
  reload,
}: {
  promotion: AdminPromotion | null
  nextSort: number
  reload: () => Promise<unknown>
}) {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [draft, setDraft] = useState({
    title: promotion?.title ?? '',
    body: promotion?.body ?? '',
    fine_print: promotion?.fine_print ?? '',
    when_label: promotion?.when_label ?? '',
    button_label: promotion?.button_label ?? '',
    button_link: promotion?.button_link ?? '',
    show_from: promotion?.show_from ?? '',
    show_until: promotion?.show_until ?? '',
    is_enabled: promotion?.is_enabled ?? true,
  })
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null)
  const set = <K extends keyof typeof draft>(key: K, value: (typeof draft)[K]) =>
    setDraft((d) => ({ ...d, [key]: value }))

  async function refreshAll() {
    await queryClient.invalidateQueries({ queryKey: ['admin'] })
    await queryClient.invalidateQueries({ queryKey: ['promotions'] })
  }

  async function run(task: () => Promise<void>, okText?: string) {
    setBusy(true)
    setMessage(null)
    try {
      await task()
      if (okText) setMessage({ ok: true, text: okText })
    } catch (e) {
      setMessage({ ok: false, text: e instanceof Error ? e.message : 'Something went wrong.' })
    } finally {
      setBusy(false)
    }
  }

  function onSave(e: React.FormEvent) {
    e.preventDefault()
    const parsed = promotionFormSchema.safeParse({
      ...draft,
      show_from: draft.show_from || null,
      show_until: draft.show_until || null,
    })
    if (!parsed.success) return setMessage({ ok: false, text: parsed.error.issues[0].message })
    void run(
      async () => {
        if (promotion) {
          await updatePromotion(promotion.id, promotion.version, parsed.data)
          await refreshAll()
          await reload()
        } else {
          const newId = await createPromotion(parsed.data, nextSort)
          await refreshAll()
          navigate(`/admin/promotions/${newId}`, { replace: true })
        }
      },
      promotion ? 'Saved.' : undefined,
    )
  }

  const onPoster = (files: FileList | null) => {
    if (!promotion || !files?.[0]) return
    const file = files[0]
    void run(async () => {
      const warning = await replacePoster(promotion, file)
      await refreshAll()
      await reload()
      if (warning) throw new Error(warning)
    }, 'Poster updated.')
  }

  const onDelete = () => {
    if (!promotion || !window.confirm(`Delete "${promotion.title}"? This cannot be undone.`)) return
    void run(async () => {
      const warning = await deletePromotion(promotion)
      await refreshAll()
      navigate('/admin/promotions', { replace: true })
      if (warning) window.alert(warning)
    })
  }

  return (
    <>
      <AdminTopBar title={promotion ? 'Edit promotion' : 'New promotion'} />
      <div className="abody stack" style={gap('20px')}>
        <Link className="link small" to="/admin/promotions">
          ← All promotions
        </Link>
        {promotion && (
          <section className="row top" style={gap('14px')} aria-label="Poster">
            <Photo
              path={promotion.poster_path}
              alt={promotion.title}
              className="poster-thumb big"
            />
            <div className="stack small sec" style={gap('8px')}>
              <span>
                Poster, portrait 9:16 like an Instagram story. Without one, the title is shown.
              </span>
              <label className="btn sm quiet file-btn">
                <Icon name="upload" size={16} />{' '}
                {promotion.poster_path ? 'Replace poster' : 'Upload poster'}
                <input
                  type="file"
                  accept="image/*"
                  disabled={busy}
                  onChange={(e) => (onPoster(e.target.files), (e.target.value = ''))}
                />
              </label>
            </div>
          </section>
        )}
        <form className="stack" style={gap('14px')} onSubmit={onSave} noValidate>
          <Field label="Title">
            <input value={draft.title} onChange={(e) => set('title', e.target.value)} />
          </Field>
          <Field label="Text" area>
            <textarea rows={3} value={draft.body} onChange={(e) => set('body', e.target.value)} />
          </Field>
          <Field label="Small print" area>
            <textarea
              rows={2}
              value={draft.fine_print}
              onChange={(e) => set('fine_print', e.target.value)}
            />
          </Field>
          <Field label="Date label on the poster" hint="For example: 1–31 Dec, or Any day">
            <input value={draft.when_label} onChange={(e) => set('when_label', e.target.value)} />
          </Field>
          <div className="cols c2" style={{ gap: 12 }}>
            <Field label="Show from" hint="Empty: from now">
              <input
                type="date"
                value={draft.show_from}
                onChange={(e) => set('show_from', e.target.value)}
              />
            </Field>
            <Field label="Until" hint="Empty: no end date">
              <input
                type="date"
                value={draft.show_until}
                onChange={(e) => set('show_until', e.target.value)}
              />
            </Field>
            <Field label="Button text">
              <input
                value={draft.button_label}
                onChange={(e) => set('button_label', e.target.value)}
              />
            </Field>
            <Field
              label="Button opens"
              hint="A page here, e.g. /themes/cyberpunk, or an https:// link"
            >
              <input
                value={draft.button_link}
                onChange={(e) => set('button_link', e.target.value)}
              />
            </Field>
          </div>
          <label className="check">
            <input
              type="checkbox"
              checked={draft.is_enabled}
              onChange={(e) => set('is_enabled', e.target.checked)}
            />
            <span>Show on the home page</span>
          </label>
          <div className="note-box">
            <Icon name="info" />
            <div className="small sec">
              Promotions are display only. Apply any discount as a line item when you approve the
              enquiry.
            </div>
          </div>
          {message && (
            <p
              className={`small ${message.ok ? 'ok-note' : 'bad-text'}`}
              role={message.ok ? 'status' : 'alert'}
            >
              {message.text}
            </p>
          )}
          <div className="row wrapr" style={gap('12px')}>
            <button className="btn" type="submit" disabled={busy}>
              {busy ? 'Saving…' : promotion ? 'Save' : 'Create promotion'}
            </button>
            {!promotion && (
              <span className="small muted">Add the poster after the promotion is created.</span>
            )}
            {promotion && (
              <button type="button" className="btn sm quiet" disabled={busy} onClick={onDelete}>
                <Icon name="trash" size={16} /> Delete
              </button>
            )}
          </div>
        </form>
      </div>
    </>
  )
}
