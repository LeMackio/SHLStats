import { useSyncExternalStore } from 'react'
import { pageTransition } from './pageTransition'

// Hash routing like the original site (#/tabell, #/spelare/<id>/karriar …), so every old link keeps working
// and the site runs from any static host without server rewrites.

const addressPath = () => decodeURIComponent(location.hash.replace(/^#/, '')) || '/'

// The path on screen. It follows the address, but a new page waits for its file (preload) and arrives with a transition.
let path = addressPath()
let entered = true
let turn = 0
const subs = new Set<() => void>()
const subscribe = (cb: () => void) => { subs.add(cb); return () => { subs.delete(cb) } }

// Pages load their code, and some a data file, the first time; App says how (see PAGES there)
let preload: (path: string, data: boolean) => Promise<unknown> = () => Promise.resolve()
export const onPreload = (f: typeof preload) => { preload = f }

// A page with its id, without the tab: /lag/DIF/trupp and /lag/DIF are the same page
const pageOf = (p: string) => { const s = p.split('/'); return SUB_PAGES.includes(s[1]) ? s.slice(0, 3).join('/') : `/${s[1] || ''}` }

window.addEventListener('hashchange', async () => {
  const to = addressPath(), mine = ++turn, isNew = pageOf(to) !== pageOf(path)
  const commit = () => { path = to; entered = isNew; subs.forEach((cb) => cb()) }
  if (!isNew) return commit()
  await Promise.race([preload(to, true).catch(() => {}), new Promise((r) => setTimeout(r, 400))])
  if (mine === turn) pageTransition(path, to, commit)
})
// Pointing at a link starts loading its page's code, pressing it also the data
for (const type of ['pointerover', 'pointerdown'] as const) {
  document.addEventListener(type, (e) => {
    const href = (e.target as Element).closest?.('a[href^="#/"]')?.getAttribute('href')
    if (href) preload(href.slice(1), type === 'pointerdown').catch(() => {})
  }, { passive: true })
}

export function usePath() {
  return useSyncExternalStore(subscribe, () => path)
}
// Did the last move open another page (true), or only another tab of the same one? Entrance animations play on a new page only.
export const enteredPage = () => entered

// The first part of the path: '' (Hem), 'tabell', 'match' …
export const segOf = (path: string) => path.split('/')[1] || ''

// Pages under another menu entry: a match lives under Matcher, a player under Statistik …
export const NAV_OF: Record<string, string> = { match: 'matcher', spelare: 'statistik', lag: 'tabell', avancerat: 'nexus' }
export const navKey = (seg: string) => NAV_OF[seg] ?? seg

// The page name in the phone header
export const TITLES: Record<string, string> = {
  matcher: 'Matcher', statistik: 'Statistik', tabell: 'Tabell', media: 'Media', match: 'Match', spelare: 'Spelare',
  lag: 'Lag', nyheter: 'Nyheter', nexus: 'Nexus', avancerat: 'Nexus',
}
// Sub pages get a back arrow on phones
export const SUB_PAGES = ['match', 'spelare', 'lag', 'nyheter']

export const go = (hash: string) => { location.hash = hash }
