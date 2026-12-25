import { lazy, StrictMode, Suspense } from 'react'
import { createRoot } from 'react-dom/client'
import '../index.css'

// The signed-in app and the public demo share nothing but the stylesheet, so load only one
const App = /^\/app(\/|$)/.test(window.location.pathname)
  ? lazy(() => import('../portal/Portal.tsx'))
  : lazy(() => import('./App.jsx'))

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <Suspense fallback={null}><App /></Suspense>
  </StrictMode>,
)
