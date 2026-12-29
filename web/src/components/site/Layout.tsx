import { Children, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import SegmentedControl from '@/components/arc/segmented-control/segmented-control'
import { useSwipeTabs } from '@/lib/swipeTabs'
import { go } from '@/lib/router'
import { Icon } from './Icon'
import switchStyles from './Switch.module.css'
import { SlideIndicator } from './SlideIndicator'
import { WeightText } from './WeightText'

// The top of a page: the title, with the page's controls or key figures beside it. No tagline. Phones show the title in
// the site's header instead, so there only the controls are left.
export function PageHead({ title, children }: { title: ReactNode; children?: ReactNode }) {
  return <div className={`page-head ${children ? '' : 'bare'}`}><h1>{typeof title === 'string' ? <WeightText text={title} /> : title}</h1>{children}</div>
}

// Masonry board: each item spans rows equal to its measured height, so shorter panels slot into the
// shortest column and no holes are left between them. Once laid out, every card keeps its column: a card that
// grows (an expanded list) only pushes the cards below it down, it never sends them to the other column.
// The columns are chosen again when the cards change or the board's width does.
const ROW = 4, GAP = 20
export function Board({ className = '', children }: { className?: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  const pinned = useRef('')
  const [, again] = useState(0) // a card that draws itself later (its data arrives after the page's) is laid out when it appears
  const items = Children.toArray(children).filter(Boolean)
  useLayoutEffect(() => {
    const box = ref.current
    if (!box) return
    const span = (el: Element) => { (el as HTMLElement).style.gridRowEnd = `span ${Math.max(1, Math.ceil(((el as HTMLElement).offsetHeight + GAP) / ROW))}` }
    const kids = [...box.children] as HTMLElement[]
    const pin = () => {
      const sig = `${kids.length}|${box.clientWidth}|${kids.map((el) => el.classList.contains('wide') ? 'w' : '').join('')}`
      if (pinned.current === sig) return
      for (const el of kids) el.style.gridColumnStart = ''
      kids.forEach(span)
      const cols = getComputedStyle(box).gridTemplateColumns.split(' ').filter(Boolean).length
      if (cols > 1) {
        const left = box.offsetLeft, colW = (box.clientWidth + GAP) / cols
        for (const el of kids) if (!el.classList.contains('wide')) el.style.gridColumnStart = String(Math.min(cols, Math.floor((el.offsetLeft - left + 2) / colW) + 1))
      }
      pinned.current = sig
    }
    // The board's own size: only a new width re-picks the columns (pin compares the width; growing taller does not)
    const ro = new ResizeObserver((entries) => { for (const e of entries) if (e.target === box) pin(); else span(e.target) })
    kids.forEach((el, i) => {
      el.style.setProperty('--i', String(Math.min(i, 10))) // staggered fade-in
      span(el)
      ro.observe(el)
    })
    pin()
    ro.observe(box)
    const late = new MutationObserver(() => again((n) => n + 1))
    late.observe(box, { childList: true })
    return () => { ro.disconnect(); late.disconnect() }
  })
  return <div className={`board ${className}`} ref={ref}>{items}</div>
}

// Cards in columns whose bottoms meet: the last card in every column takes the height that is left, so no part of the page is
// empty. Each child is a Col; w sets the columns' widths. A list that opens in place (a button with the class "more") grows its
// own column only, so the others are held at the height they had.
export function Cols({ w, children }: { w?: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  const lasts = () => [...(ref.current?.querySelectorAll<HTMLElement>(':scope > .col > :is(:last-child, .grow-card)') || [])]
  useEffect(() => {
    const free = () => lasts().forEach((el) => { el.style.minHeight = ''; el.style.flex = '' })
    window.addEventListener('resize', free)
    return () => window.removeEventListener('resize', free)
  }, [])
  const hold = (e: React.MouseEvent) => {
    if (!(e.target as Element).closest('.more') || lasts().some((el) => el.style.minHeight)) return // held already: closing goes back to that height
    lasts().map((el) => [el, el.offsetHeight] as const).forEach(([el, h]) => { el.style.minHeight = `${h}px`; el.style.flex = 'none' })
  }
  return <div className="cols" ref={ref} style={w ? ({ '--w': w } as React.CSSProperties) : undefined} onClickCapture={hold}>{children}</div>
}
export const Col = ({ children }: { children: ReactNode }) => <div className="col">{children}</div>

const TAB_ICON: Record<string, string> = {
  '': 'grid', video: 'play', spelare: 'users', skott: 'target', uppstallning: 'users', inbordes: 'swap', trupp: 'users',
  schema: 'calendar', historik: 'clock', karriar: 'chart', form: 'chart', matchlogg: 'list', mal: 'play', spelade: 'list', alla: 'calendar',
}
export type TabDef = { key: string; label: ReactNode; count?: ReactNode; icon?: string }

// A row of tabs that are links (/tabell, #/tabell/odds …), as pills with a sliding highlight
export function RouteTabs({ base, tabs, active }: { base: string; tabs: TabDef[]; active: string }) {
  const ref = useRef<HTMLElement>(null)
  // Wider than the screen (phones): scroll so the open tab is in view
  useLayoutEffect(() => {
    const t = ref.current, on = t?.querySelector<HTMLElement>('a.on')
    if (t && on && t.scrollWidth > t.clientWidth) t.scrollLeft = on.offsetLeft - (t.clientWidth - on.offsetWidth) / 2
  }, [active])
  useSwipeTabs(ref, tabs.map((t) => t.key), active, (k) => go(`${base}${k ? '/' + k : ''}`))
  return (
    <nav className="tabs has-ind" aria-label="Flikar" ref={ref}>
      <SlideIndicator kind="pill" active=".on" groupKey={`tabs${base}`} dep={active} />
      {tabs.map((t) => (
        <a key={t.key} href={`${base}${t.key ? '/' + t.key : ''}`} className={t.key === active ? 'on' : undefined} aria-current={t.key === active ? 'page' : undefined}>
          <Icon name={t.icon || TAB_ICON[t.key]} />{t.label}{t.count ? <span className="count">{t.count}</span> : null}
        </a>
      ))}
    </nav>
  )
}

// A page's views (/tabell, #/tabell/odds …) as Arc's segmented control: full width on phones
export function PageSwitch({ base, tabs, active, label = 'Visa' }: { base: string; tabs: { key: string; label: string }[]; active: string; label?: string }) {
  const ref = useRef<HTMLDivElement>(null), open = (k: string) => go(`${base}${k ? '/' + k : ''}`)
  useSwipeTabs(ref, tabs.map((t) => t.key), active, open)
  return (
    <div className="page-switch" ref={ref}>
      <SegmentedControl className={switchStyles.fill} label={label} value={active} onValueChange={open}
        options={tabs.map((t) => ({ value: t.key, label: t.label }))} />
    </div>
  )
}

// The same link tabs drawn as a pill toggle (phones)
export function SegLinks({ base, tabs, active }: { base: string; tabs: TabDef[]; active: string }) {
  return (
    <nav className="seg seg-links has-ind" aria-label="Flikar">
      <SlideIndicator kind="pill" active=".on" groupKey={`seg-links${base}`} dep={active} />
      {tabs.map((t) => (
        <a key={t.key} href={`${base}${t.key ? '/' + t.key : ''}`} className={t.key === active ? 'on' : undefined} aria-current={t.key === active ? 'page' : undefined}>{t.label}</a>
      ))}
    </nav>
  )
}

// A pill toggle of buttons: Arc's segmented control (a label that isn't plain text, such as a badge, goes after it)
export function Seg<T extends string>({ options, value, onChange, className = '', id, label, fill = false, swipe = false }: {
  options: [T, ReactNode][]
  value: T
  onChange: (v: T) => void
  className?: string
  id?: string
  label?: string
  fill?: boolean // phones: the full width, split evenly
  swipe?: boolean // phones: it holds the page's views, so a sideways swipe on the page changes it too
}) {
  const ref = useRef<HTMLDivElement>(null)
  useSwipeTabs(ref, options.map(([v]) => v), value, (v) => onChange(v as T), swipe)
  return (
    <div className={`seg-wrap ${className}`} id={id} ref={ref}>
      <SegmentedControl className={fill ? switchStyles.fill : undefined} label={label} value={value} onValueChange={(v) => onChange(v as T)}
        options={options.map(([v, l]) => (typeof l === 'string' ? { value: v, label: l } : { value: v, label: '', accessory: l }))} />
    </div>
  )
}
