import type { CSSProperties, ReactNode } from 'react'

// Line icons (drawn for this site), rendered at the current text colour. Each has its own small movement, played when the
// link or button around it is pointed at or becomes the current one. The classes say how a part moves (motion.css):
// i-grow (up from its foot), i-draw (drawn along its line), i-pop, i-lift, i-turn, i-nudge, i-back, i-tilt, i-orbit. --n delays a part.
const n = (i: number) => ({ '--n': i }) as CSSProperties
const line = (d: string, i = 0) => <path key={d} className="i-draw" pathLength={1} style={n(i)} d={d} />
const ICONS: Record<string, ReactNode> = {
  home: <><path className="i-lift" d="M3 11.5 12 4l9 7.5" /><path d="M5.5 10v10h13V10" /></>,
  calendar: <><rect x="3.5" y="5" width="17" height="15.5" rx="2.5" />{line('M3.5 10h17', 1)}<path className="i-lift" d="M8 3v4M16 3v4" /></>,
  table: <><rect x="3.5" y="4" width="17" height="16" rx="2.5" />{line('M3.5 9.5h17')}{line('M3.5 14.5h17', 1)}{line('M9 4v16', 2)}</>,
  user: <><circle className="i-lift" cx="12" cy="8" r="4" /><path d="M4.5 20.5c1.4-3.6 4.3-5.5 7.5-5.5s6.1 1.9 7.5 5.5" /></>,
  users: <><circle cx="9" cy="8.5" r="3.5" /><path d="M2.5 20c1-3.4 3.6-5.3 6.5-5.3s5.5 1.9 6.5 5.3" /><path className="i-nudge" d="M15.5 5.2a3.4 3.4 0 0 1 0 6.6M17.5 14.9c1.9.6 3.3 2.2 4 4.6" /></>,
  shield: line('M12 3.2 19.5 6v6c0 4.6-3.2 7.7-7.5 8.8C7.7 19.7 4.5 16.6 4.5 12V6z'),
  play: <path className="i-nudge" d="M8 5.5v13l10.5-6.5z" />,
  grid: <>{[[4, 4], [13, 4], [13, 13], [4, 13]].map(([x, y], i) => <rect key={i} className="i-pop" style={n(i)} x={x} y={y} width="7" height="7" rx="1.5" />)}</>,
  target: <><circle className="i-pop" style={n(1)} cx="12" cy="12" r="8.5" /><circle className="i-pop" cx="12" cy="12" r="4" /></>,
  swap: <><path className="i-nudge" d="M4 8h14l-3.5-3.5" /><path className="i-back" d="M20 16H6l3.5 3.5" /></>,
  clock: <><circle cx="12" cy="12" r="8.5" /><path className="i-turn" d="M12 12V7.5" /><path d="m12 12 3 2" /></>,
  list: <>{line('M9 6.5h11')}{line('M9 12h11', 1)}{line('M9 17.5h11', 2)}<path d="M4.5 6.5h.01M4.5 12h.01M4.5 17.5h.01" /></>,
  chart: <><path className="i-grow" d="M4 20v-8" /><path className="i-grow" style={n(1)} d="M10 20V5" /><path className="i-grow" style={n(2)} d="M16 20v-9" /><path d="M2.5 20h19" /></>,
  trophy: <g className="i-tilt"><path d="M8 4h8v5a4 4 0 0 1-8 0z" /><path d="M8 6H5.5a2.5 2.5 0 0 0 2.6 3.6M16 6h2.5a2.5 2.5 0 0 1-2.6 3.6M12 13v3.5M8.5 20h7M10 16.5h4" /></g>,
  search: <g className="i-orbit"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></g>,
}

export function Icon({ name }: { name: string }) {
  const body = ICONS[name]
  return body ? <svg className="ic" viewBox="0 0 24 24" aria-hidden="true">{body}</svg> : null
}
