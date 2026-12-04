import { NavLink, Navigate, Outlet, useNavigate } from 'react-router'
import { Brand } from '../../components/Brand'
import { Icon, type IconName } from '../../components/Icon'
import { LoadState } from '../../components/PageShell'
import { signOut, useAdminStatus, useRefreshAdminStatus } from './auth/adminAuth'

// Admin areas so far; later phases add the dashboard and settings (spec 3.0). The phone tab bar uses the
// short labels so every area fits in one row.
const NAV: { to: string; icon: IconName; label: string; short: string }[] = [
  { to: '/admin/enquiries', icon: 'inbox', label: 'Enquiries', short: 'Enquiries' },
  { to: '/admin/calendar', icon: 'calendar', label: 'Calendar', short: 'Calendar' },
  { to: '/admin/themes', icon: 'image', label: 'Themes', short: 'Themes' },
  { to: '/admin/promotions', icon: 'megaphone', label: 'Promotions', short: 'Promos' },
  { to: '/admin/links', icon: 'link', label: 'Direct links', short: 'Links' },
  { to: '/admin/image', icon: 'download', label: 'Availability image', short: 'Image' },
]

/** Admin shell (sidebar on desktop, tab bar on phones). Only verified admin sessions get in. */
export function AdminLayout() {
  const status = useAdminStatus()
  const refresh = useRefreshAdminStatus()
  const navigate = useNavigate()

  if (status.isPending || status.isError) return <LoadState isError={status.isError} />
  if (!status.data?.verified) return <Navigate to="/admin/login" replace />

  const role = status.data.role === 'owner' ? 'Owner' : 'Admin'
  async function onSignOut() {
    await signOut()
    await refresh()
    navigate('/admin/login', { replace: true })
  }

  return (
    <div className="admin">
      <nav className="side" aria-label="Admin">
        <Brand />
        {NAV.map((n) => (
          <NavLink key={n.to} to={n.to} className={({ isActive }) => (isActive ? 'on' : '')}>
            <Icon name={n.icon} />
            {n.label}
          </NavLink>
        ))}
        <div className="me">
          <span className="avatar">
            {(status.data.display_name ?? role).slice(0, 2).toUpperCase()}
          </span>
          <div className="grow">
            <div>{status.data.display_name}</div>
            <div className="mono muted">{role}</div>
          </div>
          <button type="button" className="iconbtn" onClick={onSignOut} aria-label="Sign out">
            <Icon name="logout" size={16} />
          </button>
        </div>
      </nav>
      <div className="amain">
        <Outlet />
        <nav className="tabbar" aria-label="Admin sections">
          {NAV.map((n) => (
            <NavLink key={n.to} to={n.to} className={({ isActive }) => (isActive ? 'on' : '')}>
              <Icon name={n.icon} size={20} />
              <span aria-hidden="true">{n.short}</span>
              <span className="sr-only">{n.label}</span>
            </NavLink>
          ))}
          <button type="button" className="tab-signout" onClick={onSignOut}>
            <Icon name="logout" size={20} />
            Sign out
          </button>
        </nav>
      </div>
    </div>
  )
}

/** The cream top bar of an admin page. */
export function AdminTopBar({ title, actions }: { title: string; actions?: React.ReactNode }) {
  return (
    <div className="atop">
      <div className="title">{title}</div>
      {actions}
    </div>
  )
}
