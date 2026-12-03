import { Navigate, Route, Routes } from 'react-router'
import { AdminLayout } from './AdminLayout'
import { AdminEnquiriesPage } from './enquiries/AdminEnquiriesPage'
import { EnquiryReviewPage } from './enquiries/EnquiryReviewPage'
import { AdminPromotionsPage } from './promotions/AdminPromotionsPage'
import { PromotionEditorPage } from './promotions/PromotionEditorPage'
import { AdminLoginPage } from './auth/AdminLoginPage'
import { AdminThemesPage } from './themes/AdminThemesPage'
import { ThemeEditorPage } from './themes/ThemeEditorPage'

/** Everything under /admin. Loaded as its own bundle, so visitors never download admin code. */
export default function AdminRoutes() {
  return (
    <Routes>
      <Route path="login" element={<AdminLoginPage />} />
      <Route element={<AdminLayout />}>
        <Route index element={<Navigate to="enquiries" replace />} />
        <Route path="enquiries" element={<AdminEnquiriesPage />} />
        <Route path="enquiries/:id" element={<EnquiryReviewPage />} />
        <Route path="themes" element={<AdminThemesPage />} />
        <Route path="themes/:id" element={<ThemeEditorPage />} />
        <Route path="promotions" element={<AdminPromotionsPage />} />
        <Route path="promotions/:id" element={<PromotionEditorPage />} />
        <Route path="*" element={<Navigate to="enquiries" replace />} />
      </Route>
    </Routes>
  )
}
