import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { BrowserRouter, Route, Routes } from 'react-router'
import { CalendarPage } from './features/calendar/CalendarPage'
import { FindPage } from './features/calendar/FindPage'
import { LinkPage } from './features/links/LinkPage'
import { HomePage } from './features/catalog/home/HomePage'
import { ThemePage } from './features/catalog/ThemePage'
import { EnquiryPage } from './features/enquiry/EnquiryPage'
import { StatusPage } from './features/enquiry/StatusPage'
import { TermsPage } from './features/enquiry/TermsPage'
import { HealthPage } from './features/health/HealthPage'
import { NotFoundPage } from './features/not-found/NotFoundPage'
import { ScrollToHash } from './components/ScrollToHash'
import { LoadState } from './components/PageShell'
import { lazy, Suspense } from 'react'

const AdminRoutes = lazy(() => import('./features/admin/AdminRoutes'))

const queryClient = new QueryClient({
  defaultOptions: { queries: { refetchOnWindowFocus: true, retry: 1 } },
})

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <ScrollToHash />
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/themes/:slug" element={<ThemePage />} />
          <Route path="/enquire" element={<EnquiryPage />} />
          <Route path="/s/:token" element={<StatusPage />} />
          <Route path="/calendar" element={<CalendarPage />} />
          <Route path="/find" element={<FindPage />} />
          <Route path="/e/:token" element={<LinkPage />} />
          <Route path="/r/:token" element={<LinkPage />} />
          <Route path="/terms" element={<TermsPage kind="terms" />} />
          <Route path="/privacy" element={<TermsPage kind="privacy" />} />
          <Route path="/health" element={<HealthPage />} />
          <Route
            path="/admin/*"
            element={
              <Suspense fallback={<LoadState isError={false} />}>
                <AdminRoutes />
              </Suspense>
            }
          />
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </BrowserRouter>
    </QueryClientProvider>
  )
}
