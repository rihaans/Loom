import { lazy, Suspense } from 'react'
import { Route, Routes, useLocation } from 'react-router-dom'
import AppShell from './components/AppShell'
import ErrorBoundary from './components/ErrorBoundary'
import { Spinner } from './components/ui'
import Home from './pages/Home'

// The build page carries React Flow, the heaviest dependency by far; keep it
// (and history) out of the bundle the build form needs.
const Build = lazy(() => import('./pages/Build'))
const Runs = lazy(() => import('./pages/Runs'))
const NotFound = lazy(() => import('./pages/NotFound'))

export default function App() {
  const { pathname } = useLocation()
  return (
    <AppShell>
      {/* Navigating away from a broken page clears the error. */}
      <ErrorBoundary resetKey={pathname}>
        <Suspense fallback={<Spinner className="h-[60vh]" />}>
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/build/:runId" element={<Build />} />
            <Route path="/runs" element={<Runs />} />
            <Route path="*" element={<NotFound />} />
          </Routes>
        </Suspense>
      </ErrorBoundary>
    </AppShell>
  )
}
