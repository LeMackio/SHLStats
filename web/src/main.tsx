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
      <DataProvider loading={<><header className="top" aria-hidden="true"><div className="top-in" /></header><main id="app" aria-busy="true"><Skeleton /></main></>} failed={failed}>
        <App />
      </DataProvider>
    </ThemeProvider>
  </StrictMode>,
)

startLang().then(start)
