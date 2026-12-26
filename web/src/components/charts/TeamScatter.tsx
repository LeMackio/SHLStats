import { useState } from 'react'
import { Empty } from '@/components/site/Panel'
import { TeamBadge } from '@/components/site/TeamBadge'
import { useData } from '@/data/context'
import { dec, sum } from '@/lib/format'
import { Fit } from './Fit'
import styles from './TeamScatter.module.css'

export interface ScatterRow { code: string; name: string; x: number | null; y: number | null }
type Pt = { code: string; name: string; x: number; y: number }

// Attack (x) against defence (y): fewer against plots higher, so the best teams sit top right. The four slabs meet at the
// average. One team is always read out: the followed one, or the best, until another is pointed at.
export function TeamScatter({ rows, what = ['gjorda', 'insläppta'], corners = ['Tätast', 'Bäst åt båda håll', 'Släpper in mest', 'Målgladast'] }: {
  rows: ScatterRow[]
  what?: [string, string]
  corners?: [string, string, string, string] // top left, top right, bottom left, bottom right
}) {
  const { teams, fav } = useData()
  const [pick, setPick] = useState<string | null>(null)
  const pts = rows.filter((r): r is Pt => r.x != null && r.y != null)
  if (!pts.length) return <Empty>Inga spelade matcher ännu.</Empty>
  const best = [...pts].sort((a, b) => (b.x - b.y) - (a.x - a.y))[0]
  const sel = pts.find((p) => p.code === pick) ?? pts.find((p) => p.code === fav) ?? best
  const mx = sum(pts.map((r) => r.x)) / pts.length, my = sum(pts.map((r) => r.y)) / pts.length
  const [x0, x1] = [Math.min(...pts.map((r) => r.x)), Math.max(...pts.map((r) => r.x))], [y0, y1] = [Math.min(...pts.map((r) => r.y)), Math.max(...pts.map((r) => r.y))]
  return (
    <div className={styles.wrap}>
      <a className={styles.read} href={`#/lag/${sel.code}`}>
        <TeamBadge code={sel.code} size="md" /><b><i className={styles.long}>{sel.name}</i><i className={styles.short}>{sel.code}</i></b>
        <span><b className="num">{dec(sel.x, 2)}</b><small>{what[0]}</small></span><span><b className="num">{dec(sel.y, 2)}</b><small>{what[1]}</small></span>
      </a>
      <Fit className={styles.plot}>
        {(W) => {
          const H = Math.max(360, Math.min(640, Math.round(W * 0.96))), pad = 34, S = W < 460 ? 28 : 34
          const X = (v: number) => pad + (v - x0) / (x1 - x0 || 1) * (W - 2 * pad), Y = (v: number) => pad + 8 + (v - y0) / (y1 - y0 || 1) * (H - 2 * pad - 16)
          const cx = X(mx), cy = Y(my), g = 3
          // Logos that would cover each other are nudged apart
          const at = pts.map((p) => ({ ...p, px: X(p.x), py: Y(p.y) }))
          for (let k = 0; k < 40; k++) for (const a of at) for (const b of at) {
            if (a === b) continue
            const dx = b.px - a.px, dy = b.py - a.py, d = Math.hypot(dx, dy) || 0.1, min = S * 0.96
            if (d < min) { const m = (min - d) / 2; a.px -= dx / d * m; a.py -= dy / d * m; b.px += dx / d * m; b.py += dy / d * m }
          }
          const right = sel.x >= mx, up = sel.y <= my, me = at.find((a) => a.code === sel.code)!
          const quad = (x: number, y: number, w: number, h: number, on: boolean) => <rect className={`${styles.q} ${on ? styles.on : ''}`} x={x} y={y} width={Math.max(0, w)} height={Math.max(0, h)} rx="14" />
          return (
            <svg className={`${styles.svg} ${styles.dim}`} viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Lagen mot ligans snitt" onPointerLeave={() => setPick(null)}>
              {quad(0, 0, cx - g, cy - g, !right && up)}{quad(cx + g, 0, W - cx - g, cy - g, right && up)}
              {quad(0, cy + g, cx - g, H - cy - g, !right && !up)}{quad(cx + g, cy + g, W - cx - g, H - cy - g, right && !up)}
              <text className={styles.lbl} x="14" y="24">{corners[0]}</text><text className={styles.lbl} x={W - 14} y="24" textAnchor="end">{corners[1]}</text>
              <text className={styles.lbl} x="14" y={H - 14}>{corners[2]}</text><text className={styles.lbl} x={W - 14} y={H - 14} textAnchor="end">{corners[3]}</text>
              <line className={styles.guide} x1={cx} x2={me.px} y1={me.py} y2={me.py} /><line className={styles.guide} x1={me.px} x2={me.px} y1={cy} y2={me.py} />
              {[...at].sort((a, b) => Number(a.code === sel.code) - Number(b.code === sel.code)).map((p) => (
                <a key={p.code} className={`${styles.team} ${p.code === sel.code ? styles.sel : ''}`} href={`#/lag/${p.code}`} aria-label={`${p.name}: ${dec(p.x, 2)} ${what[0]}, ${dec(p.y, 2)} ${what[1]}`}
                  onPointerEnter={() => setPick(p.code)} onFocus={() => setPick(p.code)}
                  onClick={(e) => { if (matchMedia('(hover: none)').matches && pick !== p.code) { e.preventDefault(); setPick(p.code) } }}>
                  <circle cx={p.px} cy={p.py} r={S * 0.62} fill="transparent" />
                  {teams[p.code]?.logo
                    ? <image href={teams[p.code].logo} x={p.px - S / 2} y={p.py - S / 2} width={S} height={S} />
                    : <text x={p.px} y={p.py + 4} textAnchor="middle" fontSize="12" fontWeight="700" style={{ fill: 'var(--text)' }}>{p.code}</text>}
                </a>
              ))}
            </svg>
          )
        }}
      </Fit>
    </div>
  )
}
