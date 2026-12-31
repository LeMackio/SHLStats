import { useEffect, useRef, useState, type ReactNode } from 'react'
import { setLang, useLang } from '@/i18n'
import { usePageName } from '@/lib/pageTitle'
import { go, segOf, TITLES } from '@/lib/router'
import { THEMES, useTheme, type ThemeName } from '@/lib/theme'
import { Search as SearchIcon } from 'lucide-react'
import searchStyles from './SearchPalette.module.css'
import { SlideIndicator } from './SlideIndicator'
import { StripControls } from './Strip'
import { Logo } from '@/components/site/Logo'

const THEME_ICON: Record<ThemeName, ReactNode> = {
  dark: <svg viewBox="0 0 24 24" fill="currentColor"><path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5Z" /></svg>,
  light: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="12" cy="12" r="4.2" /><path d="M12 2v2.5M12 19.5V22M2 12h2.5M19.5 12H22M4.9 4.9l1.8 1.8M17.3 17.3l1.8 1.8M4.9 19.1l1.8-1.8M17.3 6.7l1.8-1.8" /></svg>,
}
const THEME_LABEL: Record<ThemeName, [string, string]> = { dark: ['Mörkt', 'Mörkt tema'], light: ['Ljust', 'Ljust tema'] }

// Computers: the score strip (children) at the very top, and under it the logo, the strip's buttons, language and theme in one
// row. The strip goes from one edge of the window to the other, so its games leave at the window's edge; the pages are in the rail. Phones: the logo or
// the page's name with search.
export function Header({ path, onSearch, onSettings, children }: {
  path: string
  onSearch: () => void
  onSettings: () => void
  children?: ReactNode
}) {
  const seg = segOf(path), pageName = usePageName(path, { phone: true })
  return (
    <header className="top">
      {children}
      <div className="top-in">
        <a className="brand" href="/" aria-label="SHLstats startsida">
          <Logo />
        </a>
        {/* Phones: the page name (with a back arrow on sub pages) replaces the logo outside Hem */}
        <button className="m-back" aria-label="Tillbaka" onClick={() => { if (history.length > 1) history.back(); else go('/') }}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M15 5l-7 7 7 7" /></svg>
        </button>
        <span className="m-title brand-word">{pageName || TITLES[seg] || ''}</span>
        <StripControls />
        <div className="top-tools">
          <button className="settings-btn" aria-label="Inställningar" onClick={onSettings}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="3.2" /><path d="M19.4 15a1.7 1.7 0 0 0 .34 1.87l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.7 1.7 0 0 0-1.87-.34 1.7 1.7 0 0 0-1.03 1.56V21a2 2 0 1 1-4 0v-.09a1.7 1.7 0 0 0-1.11-1.56 1.7 1.7 0 0 0-1.87.34l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.7 1.7 0 0 0 4.54 15a1.7 1.7 0 0 0-1.56-1.03H3a2 2 0 1 1 0-4h.09A1.7 1.7 0 0 0 4.65 8.9a1.7 1.7 0 0 0-.34-1.87l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.7 1.7 0 0 0 1.87.34H9a1.7 1.7 0 0 0 1.03-1.56V3a2 2 0 1 1 4 0v.09a1.7 1.7 0 0 0 1.03 1.56 1.7 1.7 0 0 0 1.87-.34l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.7 1.7 0 0 0-.34 1.87V9c.26.6.85 1 1.51 1.03H21a2 2 0 1 1 0 4h-.09a1.7 1.7 0 0 0-1.51 1.03z" /></svg>
          </button>
          {/* Phones: opens the search palette. Computers have it in the rail (also ⌘K, Ctrl K or "/") */}
          <button className={searchStyles.trigger} onClick={onSearch} aria-label="Sök spelare, lag eller sida" aria-keyshortcuts="Control+K Meta+K /">
            <SearchIcon size={16} strokeWidth={1.75} aria-hidden="true" />
          </button>
          <LangButton />
          <ThemeMenu />
        </div>
      </div>
    </header>
  )
}

// Language: the button names the one it switches to, in that language
function LangButton() {
  const next = useLang() === 'sv' ? 'en' : 'sv'
  const name = { sv: 'Svenska', en: 'English' }[next]
  return <button className="theme-btn lang-btn" lang={next} translate="no" aria-label={name} title={name} onClick={() => setLang(next)}>{next.toUpperCase()}</button>
}

// Theme: one button showing the current theme; it opens a small menu with the two themes
function ThemeMenu() {
  const { current, setTheme } = useTheme()
  const [open, setOpen] = useState(false)
  const menu = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const onClick = (e: MouseEvent) => { if (!menu.current?.contains(e.target as Node)) setOpen(false) }
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false) }
    document.addEventListener('click', onClick)
    document.addEventListener('keydown', onKey)
    return () => { document.removeEventListener('click', onClick); document.removeEventListener('keydown', onKey) }
  }, [])
  return (
    <div className={`theme-menu ${open ? 'open' : ''}`} ref={menu}>
      <button className="theme-btn" aria-haspopup="true" aria-expanded={open} aria-label="Färgtema" title="Färgtema" onClick={() => setOpen(!open)}>
        {THEME_ICON[current]}
      </button>
      <div className="theme-toggle has-ind" role="group" aria-label="Färgtema">
        <SlideIndicator kind="pill" active='[aria-pressed="true"]' groupKey="theme-toggle" dep={`${current}|${open}`} />
        {THEMES.map((t) => (
          <button key={t} aria-label={THEME_LABEL[t][1]} aria-pressed={t === current} onClick={() => { setTheme(t); setOpen(false) }}>
            {THEME_ICON[t]}<span>{THEME_LABEL[t][0]}</span>
          </button>
        ))}
      </div>
    </div>
  )
}
