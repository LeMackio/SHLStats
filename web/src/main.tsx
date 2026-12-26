import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import { startLang } from './i18n'
import App from './App.tsx'
import { Panel, Skeleton } from './components/site/Panel'
import { ThemeProvider } from './components/site/ThemeProvider'
import { DataProvider } from './data/DataProvider'

const failed = (
  <main id="app">
    <Panel title="Kunde inte ladda data"><p>SHL-datan kunde inte hämtas. Ladda om sidan om en stund.</p></Panel>
  </main>
)

const start = () => createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ThemeProvider>
      <DataProvider loading={<main id="app" aria-busy="true"><Skeleton /></main>} failed={failed}>
        <App />
      </DataProvider>
    </ThemeProvider>
  </StrictMode>,
)

// While developing, ?testmatch adds a pretend live game with buttons (src/dev/testMatch.tsx)
if (import.meta.env.DEV && new URLSearchParams(location.search).has('testmatch')) Promise.all([import('./dev/testMatch'), startLang()]).then(start)
else startLang().then(start)
