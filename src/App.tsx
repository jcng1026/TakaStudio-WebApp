import { BrowserRouter, Route, Routes } from 'react-router'
import { HealthPage } from './features/health/HealthPage'
import { HomePage } from './features/home/HomePage'
import { NotFoundPage } from './features/not-found/NotFoundPage'

export function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<HomePage />} />
        <Route path="/health" element={<HealthPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </BrowserRouter>
  )
}
