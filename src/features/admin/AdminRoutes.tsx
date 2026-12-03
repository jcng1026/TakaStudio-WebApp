import { Navigate, Route, Routes } from 'react-router'
import { AdminLayout, AdminTopBar } from './AdminLayout'
import { AdminLoginPage } from './auth/AdminLoginPage'
import { AdminThemesPage } from './themes/AdminThemesPage'
import { ThemeEditorPage } from './themes/ThemeEditorPage'

/** Everything under /admin. Loaded as its own bundle, so visitors never download admin code. */
export default function AdminRoutes() {
  return (
    <Routes>
      <Route path="login" element={<AdminLoginPage />} />
      <Route element={<AdminLayout />}>
        <Route index element={<Navigate to="themes" replace />} />
        <Route path="themes" element={<AdminThemesPage />} />
        <Route path="themes/:id" element={<ThemeEditorPage />} />
        <Route
          path="promotions"
          element={
            <>
              <AdminTopBar title="Promotions" />
              <div className="abody">
                <p className="sec">Promotions management is coming next.</p>
              </div>
            </>
          }
        />
        <Route path="*" element={<Navigate to="themes" replace />} />
      </Route>
    </Routes>
  )
}
