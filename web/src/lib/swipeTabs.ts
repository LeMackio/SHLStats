import { useEffect, useLayoutEffect, type RefObject } from 'react'
import { flushSync } from 'react-dom'
import { scroller } from './scroller'

// Phones: swipe sideways on a page to open the tab beside the open one. What lies under the tabs follows the finger.
// The page's row of tabs signs up with useSwipeTabs (RouteTabs and PageSwitch always do, Seg with `swipe`).
type Tabs = { row: HTMLElement; keys: string[]; active: string; open: (key: string) => void }
let tabs: Tabs | null = null

export function useSwipeTabs(row: RefObject<HTMLElement | null>, keys: string[], active: string, open: (key: string) => void, on = true) {
  useLayoutEffect(() => {
    if (!on || !row.current) return
    const mine = tabs = { row: row.current, keys, active, open }
    return () => { if (tabs === mine) tabs = null }
  })
}

// Everything on the page after the card or heading that holds the tabs
function under(row: HTMLElement) {
  let top: Element = row
  while (top.parentElement && top.parentElement.id !== 'app') top = top.parentElement
  const out: HTMLElement[] = []
  for (let el = top.nextElementSibling; el; el = el.nextElementSibling) out.push(el as HTMLElement)
  return out
}

// Does something between the finger and the page already use sideways movement: a row that scrolls, a chart, a slider?
function taken(from: Element, page: Element) {
  for (let el: Element | null = from; el && el !== page; el = el.parentElement) {
    if (el.matches('input, textarea, select, [role="slider"]')) return true
    const s = getComputedStyle(el)
    if (s.touchAction !== 'auto' && s.touchAction !== 'manipulation') return true
    if (/auto|scroll/.test(s.overflowX) && el.scrollWidth > el.clientWidth + 1) return true
  }
  return false
}

const EDGE = 24 // the phone's own swipe back starts at the screen's edge
const place = (els: HTMLElement[], x: number | null) => els.forEach((el) => { el.style.translate = x == null ? '' : `${x}px` })

export function useSwipeBetweenTabs() {
  useEffect(() => {
    const page = document.getElementById('root')!, phone = matchMedia('(max-width: 700px)'), calm = matchMedia('(prefers-reduced-motion: reduce)')
    let x0: number | null = null, y0 = 0, t0 = 0, dx = 0, dragging = false, busy = false
    let moved: HTMLElement[] = []
    const slide = (els: HTMLElement[], from: number, to: number, ms: number, easing: string) =>
      Promise.all(els.map((el) => el.animate({ translate: [`${from}px`, `${to}px`] }, { duration: calm.matches ? 0 : ms, easing, fill: 'backwards' }).finished.catch(() => {})))
    const beside = (d: number) => { const i = tabs ? tabs.keys.indexOf(tabs.active) : -1; return i < 0 ? undefined : tabs!.keys[i + (d < 0 ? 1 : -1)] }
    const at = () => dx * (beside(dx) == null ? 0.2 : 1) // resists at the first and the last tab

    const start = (e: TouchEvent) => {
      const t = e.touches[0]
      x0 = null
      if (busy || dragging || !tabs || e.touches.length > 1 || !phone.matches || t.clientX < EDGE || t.clientX > innerWidth - EDGE || taken(e.target as Element, page)) return
      x0 = t.clientX; y0 = t.clientY; t0 = e.timeStamp; dx = 0
    }
    const move = (e: TouchEvent) => {
      if (x0 == null || !tabs) return
      const x = e.touches[0].clientX - x0, y = e.touches[0].clientY - y0
      if (!dragging) {
        if (Math.abs(y) > 10 && Math.abs(y) >= Math.abs(x)) { x0 = null; return } // scrolling up or down
        if (Math.abs(x) < 12) return
        dragging = true; x0 += Math.sign(x) * 12; t0 = e.timeStamp // starts where the finger is, without a jump
        moved = under(tabs.row)
      }
      if (e.cancelable) e.preventDefault() // or the browser takes the swipe for its own: back a page, or a scroll
      dx = e.touches[0].clientX - x0
      place(moved, at())
    }
    const settle = () => { const from = at(); place(moved, null); slide(moved, from, 0, 260, 'cubic-bezier(.2, .8, .2, 1)'); dragging = false; x0 = null }
    const end = async (e: TouchEvent) => {
      if (!dragging) { x0 = null; return }
      const to = beside(dx), flick = Math.abs(dx) > 24 && Math.abs(dx) / Math.max(1, e.timeStamp - t0) > 0.4
      if (to == null || !tabs || !(flick || Math.abs(dx) > innerWidth * 0.3)) return settle()
      const { row, open } = tabs, side = Math.sign(dx) * innerWidth, old = moved
      dragging = false; x0 = null; busy = true
      const out = slide(old, dx, side, 150, 'ease-out')
      place(old, side)
      await out
      busy = false
      if (tabs?.row === row) {
        flushSync(() => open(to))
        const now = tabs?.row ?? row // the page is drawn anew for each address
        // Swiped far down the page: the new tab starts at its top, with the tabs in view
        const over = now.getBoundingClientRect().top - (document.querySelector('header.top')?.getBoundingClientRect().bottom ?? 0) - 12
        if (over < 0) scroller().scrollTop += over
        slide(under(now), -side, 0, 280, 'cubic-bezier(.2, .8, .2, 1)')
      }
      place(old, null)
    }
    const cancel = () => { if (dragging) settle(); x0 = null }
    page.addEventListener('touchstart', start, { passive: true })
    page.addEventListener('touchmove', move, { passive: false })
    page.addEventListener('touchend', end)
    page.addEventListener('touchcancel', cancel)
    return () => {
      page.removeEventListener('touchstart', start)
      page.removeEventListener('touchmove', move)
      page.removeEventListener('touchend', end)
      page.removeEventListener('touchcancel', cancel)
    }
  }, [])
}
