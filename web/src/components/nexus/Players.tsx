import { useState } from 'react'
import { Fit } from '@/components/charts/Fit'
import { SortableTable, type Col } from '@/components/site/SortableTable'
import { Avatar, TeamBadge } from '@/components/site/TeamBadge'
import { useData } from '@/data/context'
import type { Edge } from '@/data/edge'
import { dec, signed } from '@/lib/format'
import { gameScore } from '@/lib/stats'
import type { Goalie, Skater } from '@/lib/types'
import styles from './Nexus.module.css'

export type SkE = Skater & { e: { sog: number; g: number; xg: number; hd: number; hdg: number; dist: number; long: number; att: number } }
export type GkE = Goalie & { e: { sa: number; ga: number; xga: number; hd: [number, number]; md: [number, number]; ld: [number, number] } }

// Goals against expected goals, a dot per skater: above the diagonal they score more than their chances say. One player is
// always read out: the one furthest above it, until the pointer is near another.
export function Finishers({ rows }: { rows: SkE[] }) {
  const { fav } = useData()
  const [id, setId] = useState<string | null>(null)
  const list = rows.filter((p) => p.e.sog >= 3)
  if (!list.length) return null
  const best = [...list].sort((a, b) => (b.e.g - b.e.xg) - (a.e.g - a.e.xg))[0], sel = list.find((p) => p.id === id) ?? best
  const mx = Math.max(...list.map((p) => p.e.xg)) * 1.06, my = Math.max(...list.map((p) => p.e.g)) * 1.1
  // Players on the same spot are spread a little sideways, always the same way
  const jit = (p: SkE) => ([...p.id].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 997, 7) / 997 - 0.5)
  return (
    <div className={styles.finish}>
      <a className={styles.read} href={`#/spelare/${encodeURIComponent(sel.id)}`}>
        <Avatar id={sel.id} name={sel.name} team={sel.team} size="md" /><span className={styles.nm}><b>{sel.name}</b><small>{sel.team}</small></span>
        <span><b className="num">{sel.e.g}</b><small>mål</small></span><span><b className="num">{dec(sel.e.xg, 1)}</b><small>xG</small></span><span><b className="num">{signed(sel.e.g - sel.e.xg, 1)}</b><small>över xG</small></span>
      </a>
      <Fit>
        {(W) => {
          const H = Math.max(320, Math.min(560, W * 0.62)), X = (v: number) => v / mx * W, Y = (v: number) => H - v / my * H
          const at = list.map((p) => ({ p, x: Math.max(6, Math.min(W - 6, X(p.e.xg))), y: Math.max(8, Math.min(H - 8, Y(p.e.g) + (p.e.g ? jit(p) * H / my * 0.5 : -4 - Math.abs(jit(p)) * H / my * 0.4))) }))
          const end = Math.min(mx, my), me = at.find((a) => a.p.id === sel.id)!
          const near = (e: React.PointerEvent<SVGSVGElement>) => {
            const r = e.currentTarget.getBoundingClientRect(), px = (e.clientX - r.left) / r.width * W, py = (e.clientY - r.top) / r.height * H
            setId(at.reduce((a, b) => (Math.hypot(b.x - px, b.y - py) < Math.hypot(a.x - px, a.y - py) ? b : a)).p.id)
          }
          return (
            <svg className={styles.svg} viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Mål mot förväntade mål" onPointerMove={near} onPointerDown={near} onPointerLeave={(e) => { if (e.pointerType === 'mouse') setId(null) }}>
              <defs><clipPath id="nx-fin"><rect width={W} height={H} rx="14" /></clipPath></defs>
              <g clipPath="url(#nx-fin)"><rect className={styles.under} width={W} height={H} /><path className={styles.over} d={`M0 ${H}L${X(end)} ${Y(end)}${end < mx ? '' : `L${W} 0`}L0 0Z`} /></g>
              <text className={styles.lbl} x="14" y="24">Gör mer av chanserna</text><text className={styles.lbl} x={W - 14} y={H - 14} textAnchor="end">Borde ha gjort fler</text>
              {at.map((a) => <circle key={a.p.id} className={`${styles.pt} ${a.p.team === fav ? styles.mine : ''} ${a.p.id === sel.id ? styles.sel : ''}`} cx={a.x} cy={a.y} r={a.p.team === fav ? 6 : 4.5} />)}
              <circle className={styles.ring} cx={me.x} cy={me.y} r="10" />
            </svg>
          )
        }}
      </Fit>
    </div>
  )
}

// Every goalie by how hard the shots were
export function GoalieZones({ rows, E }: { rows: GkE[]; E: Edge }) {
  const { fav } = useData()
  const sv = ([n, g]: [number, number]) => (n ? (1 - g / n) * 100 : null), pct = (v: number) => dec(v, 1)
  const data = rows.map((g) => ({ id: g.id, name: g.name, team: g.team, sa: g.e.sa, gsax: g.e.xga - g.e.ga, per: (g.e.xga - g.e.ga) / Math.max(1, g.mins) * 60, hard: g.e.xga / g.e.sa * 100, hd: sv(g.e.hd), md: sv(g.e.md), ld: sv(g.e.ld) }))
  type R = (typeof data)[number]
  const z = E.model.zones, cols: Col<R>[] = [
    { k: 'name', label: 'Målvakt', l: true, asc: true, h: (r) => <a className="pcell" href={`#/spelare/${encodeURIComponent(r.id)}`}><TeamBadge code={r.team} /> {r.name}</a> },
    { k: 'sa', label: 'Skott' },
    { k: 'ld', label: 'Enkla', title: `Räddningsprocent på skott under ${z.md * 100} % chans`, f: pct },
    { k: 'md', label: 'Medel', title: `Räddningsprocent på skott mellan ${z.md * 100} och ${z.hd * 100} % chans`, f: pct },
    { k: 'hd', label: 'Farliga', title: `Räddningsprocent på skott över ${z.hd * 100} % chans`, f: pct },
    { k: 'hard', label: 'Svårighet', title: 'Snittchansen per skott, i procent', f: pct },
    { k: 'gsax', label: 'GSAx', title: 'Räddade mål över förväntan', f: (v: number) => signed(v, 1) },
    { k: 'per', label: 'GSAx/60', title: 'Räddade mål över förväntan per 60 minuter', f: (v: number) => signed(v, 2) },
  ]
  return <SortableTable cols={cols} rows={data} sortKey="gsax" fav={fav} minWidth={620} />
}

// Everything per 60 minutes and per game for skaters who play regularly
export function SkaterLab({ rows }: { rows: SkE[] }) {
  const { fav } = useData()
  const most = Math.max(1, ...rows.map((p) => p.gp)), d2 = (v: number) => dec(v, 2), d1 = (v: number) => dec(v, 1)
  const data = rows.filter((p) => p.gp >= most * 0.5 && p.toi > 0).map((p) => {
    const h = p.toi * p.gp / 3600
    return { id: p.id, name: p.name, team: p.team, gs: gameScore(p), p60: p.pts / h, x60: p.e.xg / h, a60: (p.e.sog + p.e.att) / h, sh: p.e.sog ? p.e.g / p.e.sog * 100 : 0, xs: p.e.sog ? p.e.xg / p.e.sog * 100 : 0, thru: p.e.sog + p.e.att ? p.e.sog / (p.e.sog + p.e.att) * 100 : 0, dist: p.e.dist, toi: p.toi / 60 }
  }).sort((a, b) => b.gs - a.gs).slice(0, 60)
  type R = (typeof data)[number]
  const cols: Col<R>[] = [
    { k: 'name', label: 'Spelare', l: true, asc: true, h: (r) => <a className="pcell" href={`#/spelare/${encodeURIComponent(r.id)}`}><TeamBadge code={r.team} /> {r.name}</a> },
    { k: 'gs', label: 'Game Score', title: 'Allt en spelare gör vägt till ett tal per match', f: d2 },
    { k: 'p60', label: 'P/60', title: 'Poäng per 60 minuter', f: d2 }, { k: 'x60', label: 'xG/60', title: 'Förväntade mål per 60 minuter', f: d2 }, { k: 'a60', label: 'Försök/60', title: 'Skottförsök per 60 minuter', f: d1 },
    { k: 'sh', label: 'Skott%', title: 'Andel av skotten på mål som gått in', f: d1 }, { k: 'xs', label: 'Chans/skott', title: 'Snittchansen per skott, i procent', f: d1 },
    { k: 'thru', label: 'På mål%', title: 'Andel av skottförsöken som når målet', f: d1 }, { k: 'dist', label: 'Avstånd', title: 'Snittavstånd i meter', f: d1 }, { k: 'toi', label: 'Istid', title: 'Minuter per match', f: d1 },
  ]
  return <SortableTable cols={cols} rows={data} sortKey="gs" fav={fav} minWidth={820} limit={15} />
}
