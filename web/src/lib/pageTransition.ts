import { flushSync } from 'react-dom'

// Moving between pages (View Transitions): the old page fades, the new one comes in, and the picture you clicked (a crest, a
// portrait, a news photo) flies to its place in the new page's header. Going back, it flies home if the link is on screen.
// Browsers without View Transitions, and people who prefer less motion, get a plain page change.

const segs = (path: string) => { const [, kind = '', id = ''] = path.split('/'); return { kind, id } }
const onScreen = (el: Element) => {
  const r = el.getBoundingClientRect()
  return r.width > 0 && r.bottom > 0 && r.right > 0 && r.top < innerHeight && r.left < innerWidth
}
type Shared = Map<string, HTMLElement> // what the picture shows (a team code, 'photo') and the element showing it
const crests = (root: ParentNode) => {
  const out: Shared = new Map()
  for (const tb of root.querySelectorAll('.tb')) {
    const img = tb.querySelector('img'), code = tb.querySelector('.tb-t')?.textContent
    if (img && code && !out.has(code) && onScreen(img)) out.set(code, img)
  }
  return out
}
const photo = (root: ParentNode | null | undefined, sel: string): Shared => {
  const img = [...(root?.querySelectorAll<HTMLElement>(sel) ?? [])].find(onScreen)
  return new Map(img ? [['photo', img]] : [])
}

// The page's own big picture(s)
function inHeader(path: string): Shared {
  const { kind, id } = segs(path)
  if (kind === 'lag') { const m = photo(document, '.ref-logo').get('photo'); return new Map(m ? [[id, m]] : []) }
  if (kind === 'spelare') return photo(document, '.ref-photo')
  if (kind === 'nyheter') return photo(document, '.narticle-img')
  if (kind === 'match') return crests(document.querySelector('.mhead') ?? document.createElement('i'))
  return new Map()
}
// The same picture(s) in a link to that page, or in the row the link sits in
function inLink(path: string, link: Element | null | undefined): Shared {
  if (!link) return new Map()
  const { kind, id } = segs(path)
  if (kind === 'lag') { const m = crests(link).get(id); return new Map(m ? [[id, m]] : []) }
  if (kind === 'spelare') return photo(link.querySelector('img') ? link : link.closest('li, tr, .lfeat, .gl-row, .pcell'), '.av img, .portrait img')
  if (kind === 'nyheter') return photo(link, 'img')
  if (kind === 'match') return crests(link)
  return new Map()
}

// A photo has no size until it is read, even from the browser's cache: give the header's a moment
const loaded = () => Promise.race([
  Promise.all([...document.querySelectorAll<HTMLImageElement>('.ref-photo, .narticle-img')].map((img) => img.decode().catch(() => {}))),
  new Promise((r) => setTimeout(r, 200)),
])

let clicked: { link: Element; at: number } | null = null
document.addEventListener('click', (e) => {
  const link = (e.target as Element).closest?.('a[href^="#/"]')
  clicked = link ? { link, at: performance.now() } : null
}, true)
// A swipe back on a phone is already animated by the browser
let swiped = false
window.addEventListener('popstate', (e) => { swiped = !!(e as PopStateEvent & { hasUAVisualTransition?: boolean }).hasUAVisualTransition })

export function pageTransition(from: string, to: string, commit: () => void) {
  const now = () => flushSync(commit)
  if (!document.startViewTransition || swiped || document.hidden || matchMedia('(prefers-reduced-motion: reduce)').matches) return now()
  const link = clicked && performance.now() - clicked.at < 1500 && clicked.link.getAttribute('href') === `#${to}` ? clicked.link : null
  let old = inLink(to, link)
  const forward = old.size > 0
  if (!forward) old = inHeader(from)

  const names = new Map([...old.keys()].slice(0, 2).map((k, i) => [k, `shared-${i + 1}`]))
  const mark = (els: Shared, on: boolean) => els.forEach((el, k) => { el.style.viewTransitionName = on ? names.get(k) ?? '' : '' })
  let next: Shared = new Map()
  const root = document.documentElement
  root.classList.add('page-move')
  mark(old, true)
  const move = document.startViewTransition(async () => {
    now()
    mark(old, false)
    if (forward) await loaded()
    next = forward ? inHeader(to) : inLink(from, [...document.querySelectorAll(`a[href="#${CSS.escape(from).replace(/\\\//g, '/')}"]`)].find((a) => inLink(from, a).size > 0))
    mark(next, true)
  })
  move.ready.catch(() => { /* skipped: a newer page change took over */ })
  move.finished.finally(() => { mark(next, false); if (!document.querySelector(':root:active-view-transition')) root.classList.remove('page-move') })
}
