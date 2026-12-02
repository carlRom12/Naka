import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router'
import { App } from './app/App'
import { AppErrorBoundary } from './app/AppErrorBoundary'
import { initializeAppearance } from './app/appearance'
import '@fontsource-variable/plus-jakarta-sans'
import '@fontsource-variable/inter'
import './styles.css'
import './screen-refinements.css'
import './dashboard-motion.css'
import './appearance.css'
import './timeline.css'
import './entry.css'
import './history.css'
import './settings.css'
import './splash.css'

initializeAppearance()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AppErrorBoundary>
      <BrowserRouter>
        <App launchSplash />
      </BrowserRouter>
    </AppErrorBoundary>
  </StrictMode>,
)
