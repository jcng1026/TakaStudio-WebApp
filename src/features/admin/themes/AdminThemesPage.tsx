import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { Link } from 'react-router'
import { Icon } from '../../../components/Icon'
import { gap } from '../../../lib/style'
import { z } from 'zod'
import { LoadState } from '../../../components/PageShell'
import { Photo } from '../../../components/Photo'
import { StatusDot } from '../../../components/StatusDot'
import { supabase } from '../../../lib/supabase'
import { themeStatusSchema } from '../../catalog/api'
import { setNumber, statusLabel } from '../../catalog/themeStatus'
import { AdminTopBar } from '../AdminLayout'

const adminThemeSchema = z.object({
  id: z.string(),
  slug: z.string(),
  set_no: z.number(),
  title: z.string(),
  available_from: z.string().nullable(),
  available_to: z.string().nullable(),
  status: themeStatusSchema,
  theme_photos: z.array(
    z.object({ storage_path: z.string(), position: z.number(), focal_point: z.string() }),
  ),
})
type AdminTheme = z.infer<typeof adminThemeSchema>

async function fetchAllThemes(): Promise<AdminTheme[]> {
  if (!supabase) throw new Error('The app is not configured.')
  // A verified admin's session sees every theme, including disabled and binned ones (row-level security).
  const { data, error } = await supabase
    .from('themes')
    .select(
      'id,slug,set_no,title,available_from,available_to,status,theme_photos(storage_path,position,focal_point)',
    )
    .order('set_no')
  if (error) throw error
  return z.array(adminThemeSchema).parse(data)
}

const FILTERS: { label: string; statuses: AdminTheme['status'][] }[] = [
  { label: 'All', statuses: ['active', 'limited', 'upcoming', 'expired', 'disabled'] },
  { label: 'Active', statuses: ['active', 'limited'] },
  { label: 'Upcoming', statuses: ['upcoming'] },
  { label: 'Ended', statuses: ['expired'] },
  { label: 'Disabled', statuses: ['disabled'] },
  { label: 'Bin', statuses: ['deleted'] },
]

const ADMIN_LABEL: Partial<Record<AdminTheme['status'], string>> = {
  disabled: 'Disabled (hidden)',
  deleted: 'In the bin',
}

export function AdminThemesPage() {
  const themes = useQuery({ queryKey: ['admin', 'themes'], queryFn: fetchAllThemes })
  const [filter, setFilter] = useState(FILTERS[0].label)
  const active = FILTERS.find((f) => f.label === filter) ?? FILTERS[0]
  const shown = themes.data?.filter((t) => active.statuses.includes(t.status))
  return (
    <>
      <AdminTopBar
        title="Themes"
        actions={
          <Link className="btn sm" to="/admin/themes/new">
            <Icon name="plus" size={16} /> New theme
          </Link>
        }
      />
      <div className="abody stack" style={gap('16px')}>
        <div className="chips" role="group" aria-label="Filter themes">
          {FILTERS.map((f) => (
            <button
              key={f.label}
              type="button"
              className={`chip ${f.label === filter ? 'on' : ''}`}
              aria-pressed={f.label === filter}
              onClick={() => setFilter(f.label)}
            >
              {f.label}
              {themes.data && (
                <span className="n">
                  {themes.data.filter((t) => f.statuses.includes(t.status)).length}
                </span>
              )}
            </button>
          ))}
        </div>
        {!shown ? (
          <LoadState isError={themes.isError} />
        ) : (
          <ul className="admin-list" aria-label="All themes">
            {shown.map((t) => {
              const cover = [...t.theme_photos].sort((a, b) => a.position - b.position)[0]
              const adminText = ADMIN_LABEL[t.status]
              const label = adminText ? { tone: '' as const, text: adminText } : statusLabel(t)
              return (
                <li key={t.id}>
                  <Link className="admin-row" to={`/admin/themes/${t.id}`}>
                    <Photo path={cover?.storage_path} focal={cover?.focal_point} className="sq" />
                    <div className="grow">
                      <div className="strong">
                        <span className="mono muted">{setNumber(t.set_no)}</span> {t.title}
                      </div>
                      <StatusDot {...label} />
                    </div>
                    <Icon name="chevronR" size={18} />
                  </Link>
                </li>
              )
            })}
          </ul>
        )}
      </div>
    </>
  )
}
