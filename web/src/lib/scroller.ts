// What scrolls the page. Opened from a phone's home screen it is #root, not the document (look.css, ":root.app"): there iPhones
// can let the whole document slide, and with it everything that should stay put, like the menu. Read and set the page's
// scroll position through this, never through window.
export const scroller = (): Element =>
  (document.documentElement.classList.contains('app') && matchMedia('(max-width: 700px)').matches && document.getElementById('root')) || document.scrollingElement || document.documentElement

// Where each page in the history was scrolled to: going back shows it where you left it, also after a reload. The browser
// can't do it here, since pages arrive after the address has changed.
const KEY = 'shlstats-scroll'
const spots = new Map<string, number>((() => { try { return JSON.parse(sessionStorage.getItem(KEY) || '[]') } catch { return [] } })())
const newId = () => Math.random().toString(36).slice(2)
let here = ''
let depth = 0
// Call when the address has changed: which entry of the history we are at. Tells how many steps that is (back is below 0).
export function enterEntry() {
  const was = depth, s = history.state as { id?: string; depth?: number } | null
  here = s?.id ?? ''; depth = s?.depth ?? 0
  if (!here) { here = newId(); history.replaceState({ id: here, depth }, '') }
  return depth - was
}
export const newEntry = () => ({ id: newId(), depth: depth + 1 })
export const rememberSpot = () => { spots.set(here, scroller().scrollTop) }
history.scrollRestoration = 'manual'
enterEntry()
addEventListener('pagehide', () => {
  rememberSpot()
  try { sessionStorage.setItem(KEY, JSON.stringify([...spots].slice(-50))) } catch { /* storage is full or off */ }
})

// Go to where this entry was left, or the top. Parts of a page may load later, so it tries for a moment until the page is
// tall enough, or the reader starts to scroll.
let run = 0
export function restoreSpot() {
  const y = spots.get(here) ?? 0, mine = ++run, until = performance.now() + 1200
  const stop = () => { run++ }
  addEventListener('touchstart', stop, { once: true, passive: true }); addEventListener('wheel', stop, { once: true, passive: true })
  const step = () => {
    if (mine !== run) return
    const el = scroller()
    el.scrollTo(0, y)
    if (Math.abs(el.scrollTop - y) > 2 && performance.now() < until) requestAnimationFrame(step)
  }
  step()
}
