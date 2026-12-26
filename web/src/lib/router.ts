import { useSyncExternalStore } from 'react'
import { pageTransition } from './pageTransition'
import { enterEntry, newEntry, rememberSpot } from './scroller'

// Every page has an address of its own (/tabell, /spelare/<id>/karriar …). On the published site each is a file that
// ../../../pages.mjs writes, so search engines and link previews can read it; inside the app a click only swaps the page.

// Without the slash the host adds at the end
export const addressPath = () => decodeURIComponent(location.pathname).replace(/\/+$/, '') || '/'
// The site's addresses used to be /#/tabell: old links and bookmarks move to the new address
const fromOldLink = () => { if (location.hash.startsWith('#/')) history.replaceState(history.state, '', location.hash.slice(1)) }
fromOldLink()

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

async function arrive(back = false) {
  fromOldLink()
  const to = addressPath()
  if (to === path) { turn++; return }
  const mine = ++turn, isNew = pageOf(to) !== pageOf(path)
  const commit = () => { path = to; entered = isNew; subs.forEach((cb) => cb()) }
  if (!isNew) return commit()
  await Promise.race([preload(to, true).catch(() => {}), new Promise((r) => setTimeout(r, 400))])
  // A page inside another (a player, a team, a game) slides in over it on phones, and out again on the way back
  if (mine === turn) pageTransition(path, to, commit, back ? (SUB_PAGES.includes(segOf(path)) ? 'back' : '') : SUB_PAGES.includes(segOf(to)) ? 'in' : '')
}
window.addEventListener('popstate', () => { rememberSpot(); arrive(enterEntry() < 0) })
export const go = (to: string) => {
  if (to === addressPath()) return
  rememberSpot()
  history.pushState(newEntry(), '', to)
  enterEntry()
  arrive()
}
// Ordinary links work as they are: a plain click stays in the app, anything else (a new tab, a download) is left to the browser
document.addEventListener('click', (e) => {
  const a = (e.target as Element).closest?.<HTMLAnchorElement>('a[href^="/"]')
  if (!a || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || a.target || a.hasAttribute('download')) return
  e.preventDefault()
  go(a.getAttribute('href')!)
})
// Pointing at a link starts loading its page's code, pressing it also the data
for (const type of ['pointerover', 'pointerdown'] as const) {
  document.addEventListener(type, (e) => {
    const href = (e.target as Element).closest?.('a[href^="/"]')?.getAttribute('href')
    if (href) preload(href, type === 'pointerdown').catch(() => {})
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
