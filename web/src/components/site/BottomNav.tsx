import { useRef, useState } from 'react'
import { useData } from '@/data/context'
import { go, navKey, segOf } from '@/lib/router'
import { Icon } from './Icon'
import { TeamBadge } from './TeamBadge'

const ITEMS: [string, string, string][] = [
  ['', 'Hem', 'home'],
  ['matcher', 'Matcher', 'calendar'],
  ['statistik', 'Statistik', 'chart'],
  ['tabell', 'Tabell', 'table'],
  ['media', 'Media', 'play'],
]

// Phones: the main menu as a flat glass bar (or, where the screen gives the page a strip down the right side, a rail in
// that strip: useSideRail). The current page sits in a pill that can be dragged along the bar: it follows the finger,
// the item under it lights up, and letting go opens that page (a tap works as usual). The stylesheet places the pill from
// --at, the item's number (a fraction while dragging), so nothing is measured or kept in step. Following a team puts its
// logo on the Hem button in place of the house icon.
export function BottomNav({ path }: { path: string }) {
  const { fav } = useData()
  const active = navKey(segOf(path)), at = ITEMS.findIndex(([key]) => key === active)
  const [last, setLast] = useState(0) // a page outside the menu hides the pill where it was, instead of sending it to the first item
  if (at >= 0 && at !== last) setLast(at)
  const nav = useRef<HTMLElement>(null)
  const drag = useRef<{ x0: number; y0: number; moved: boolean; id: number } | null>(null)
  const dragged = useRef(false) // a drag just ended: swallow the click some browsers still send
  const [held, setHeld] = useState<number | null>(null) // where the finger holds the pill

  // Along the bar: sideways for the bottom bar, up and down for the side rail
  const vertical = () => document.body.classList.contains('side-rail')
  const under = (e: React.PointerEvent) => {
    const r = nav.current!.getBoundingClientRect()
    const v = vertical() ? (e.clientY - r.top) / r.height : (e.clientX - r.left) / r.width
    return Math.max(0, Math.min(ITEMS.length - 1, v * ITEMS.length - .5))
  }

  const down = (e: React.PointerEvent) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return
    drag.current = { x0: e.clientX, y0: e.clientY, moved: false, id: e.pointerId }
  }
  const move = (e: React.PointerEvent) => {
    const d = drag.current
    if (!d || d.id !== e.pointerId) return
    if (!d.moved) {
      if ((vertical() ? Math.abs(e.clientY - d.y0) : Math.abs(e.clientX - d.x0)) < 8) return
      d.moved = true
      try { nav.current?.setPointerCapture(e.pointerId) } catch { /* the pointer already ended */ }
    }
    setHeld(under(e))
  }
  const up = (e: React.PointerEvent) => {
    const d = drag.current
    drag.current = null
    if (!d?.moved) return
    setHeld(null)
    // The pointer is captured, so no click follows: open the page here (or stay, if it is the current one)
    const to = Math.round(under(e))
    if (to !== at) go(`/${ITEMS[to][0]}`)
    dragged.current = true
    setTimeout(() => { dragged.current = false }, 0)
  }
  const cancel = () => { drag.current = null; setHeld(null) }

  return (
    <nav ref={nav} className={`bottom-nav${held != null ? ' bn-dragging' : ''}`} aria-label="Meny" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={cancel}
      onClickCapture={(e) => { if (dragged.current) { e.preventDefault(); e.stopPropagation() } }}>
      <span className="bn-pill" aria-hidden="true" hidden={at < 0 && held == null} style={{ '--at': held ?? last } as React.CSSProperties} />
      {ITEMS.map(([key, label, icon], i) => (
        <a key={key} href={`/${key}`} className={[i === at && 'on', held != null && i === Math.round(held) && 'bn-hover'].filter(Boolean).join(' ') || undefined} aria-current={i === at ? 'page' : undefined} draggable={false}>
          {/* The label in its own element, so the phone menu can fold it away completely when it shrinks */}
          {key === '' && fav ? <span className="bn-team"><TeamBadge code={fav} /></span> : <Icon name={icon} />}
          <span className="nl">{label}</span>
        </a>
      ))}
    </nav>
  )
}

export function Footer({ stamp }: { stamp: string }) {
  return (
    <footer id="foot">
      <p className="foot-upd">Uppdaterad {stamp}</p>
      <p className="foot-sig"><span className="brand-word">SHL<em>stats</em></span></p>
    </footer>
  )
}
