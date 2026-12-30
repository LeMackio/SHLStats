import type { CSSProperties, ReactNode } from 'react'
import { Fit } from '@/components/charts/Fit'
import { RollNumber } from '@/components/site/RollNumber'
import { TeamBadge } from '@/components/site/TeamBadge'
import { useData } from '@/data/context'
import { winSeries } from '@/lib/match'
import { pairColors } from '@/lib/teams'
import { useTheme } from '@/lib/theme'
import type { GameDetails, GoalEvent } from '@/lib/types'
import styles from './LiveCharts.module.css'

const minOf = (x: { p: number; t?: string }) => { const [m, s] = String(x.t || '0:0').split(':').map(Number); return (x.p - 1) * 20 + (m || 0) + (s || 0) / 60 }
const PERIOD = ['Period 1', 'Period 2', 'Period 3', 'Övertid']
const GAP = 6 // between the periods

// The time axis both charts share: three periods as slabs with a gap between them, a short fourth one when there is overtime
function timeline(W: number, minutes: number) {
  const n = Math.ceil(minutes / 20 - 1e-6), unit = (W - GAP * (n - 1)) / minutes
  const X = (m: number) => { const at = Math.min(minutes, Math.max(0, m)); return at * unit + Math.min(n - 1, Math.floor(at / 20 - (at % 20 === 0 && at > 0 ? 1 : 0))) * GAP }
  const slots = Array.from({ length: n }, (_, k) => ({ k, x: k * (20 * unit + GAP), w: Math.min(20, minutes - k * 20) * unit }))
  return { X, slots, unit }
}

function Head({ d, h, a, mid, small }: { d: GameDetails; h: ReactNode; a: ReactNode; mid: string; small?: boolean }) {
  const { tName } = useData()
  return (
    <div className={`${styles.head} ${small ? styles.low : ''}`}>
      <div className={styles.side}><TeamBadge code={d.home} size="lg" /><b className="num">{h}</b><span>{tName(d.home)}</span></div>
      <span className={styles.mid}>{mid}</span>
      <div className={styles.side}><TeamBadge code={d.away} size="lg" /><b className="num">{a}</b><span>{tName(d.away)}</span></div>
    </div>
  )
}

// A goal on a chart: the scoring club's logo on a disc, with the score beside it
function GoalMark({ d, g, x, y, label, r = 15 }: { d: GameDetails; g: GoalEvent; x: number; y: number; label?: string; r?: number }) {
  const { teams } = useData()
  const code = d[g.team], logo = teams[code]?.logo, k = r * 2 / 3, txt = `${g.scorer?.name || 'Mål'} ${g.score[0]}–${g.score[1]} (${g.t})${label ? ` · ${label}` : ''}`
  return (
    <g className={styles.goal} tabIndex={0} role="img" aria-label={txt}>
      <title>{txt}</title>
      <g><circle className={styles.ring} cx={x} cy={y} r={r} />{logo ? <image href={logo} x={x - k} y={y - k} width={k * 2} height={k * 2} /> : <circle cx={x} cy={y} r={k} fill="currentColor" />}</g>
    </g>
  )
}

// Matchbild: each side's shots on goal in blocks of five minutes, with the number on every bar. The home side's bars grow up and
// the away side's down, and the goals lie on the line between them at the minute they were scored.
const BLOCK = 5
export function Momentum({ d }: { d: GameDetails }) {
  useTheme()
  const [hc, ac] = pairColors(d.home, d.away)
  const goals = d.goals.filter((g) => g.p < 5)
  const evs = [...(d.shots || []), ...goals].filter((e) => e.p < 5)
  const L = d.live, now = L && L.p ? Math.min(65, minOf({ p: Math.min(L.p, 4), t: L.t })) : null
  const n = evs.some((e) => e.p === 4) || (now ?? 0) > 60 ? 65 : 60
  const blocks = Array.from({ length: n / BLOCK }, () => ({ home: 0, away: 0 }))
  // (a shot at 20:00 belongs to the period that ends)
  for (const e of evs) { const b = blocks[Math.min(e.p * 4 - 1, Math.floor(minOf(e) / BLOCK))]; if (b?.[e.team] != null) b[e.team]++ }
  const mx = Math.max(6, ...blocks.flatMap((b) => [b.home, b.away]))
  const shots = (side: 'home' | 'away') => d.team[side]?.SOG ?? evs.filter((e) => e.team === side).length
  return (
    <div className={styles.wrap}>
      <Head d={d} h={<RollNumber id={`mb-${d.id}h`} value={shots('home')} />} a={<RollNumber id={`mb-${d.id}a`} value={shots('away')} />} mid="Skott på mål" small />
      <Fit>
        {(W) => {
          const { X, slots, unit } = timeline(W, n), half = W < 520 ? 66 : 84, band = 30, mid = half + band / 2, ht = half * 2 + band
          const w = Math.min(34, unit * BLOCK - (W < 520 ? 5 : 10))
          const bar = (v: number, i: number, up: boolean) => {
            const h = v / mx * (half - 24), x = X(i * BLOCK + 0.001) + (unit * BLOCK - w) / 2, y = up ? half - h : half + band
            return v > 0 && <g key={`${up}${i}`}>
              <rect className={`${styles.bar} ${up ? styles.up : styles.down}`} style={{ '--n': i * 3, fill: up ? hc : ac } as CSSProperties} x={x} y={y} width={w} height={h} rx="5" />
              <text className={styles.count} x={x + w / 2} y={up ? y - 6 : y + h + 15} textAnchor="middle">{v}</text>
            </g>
          }
          // Goals close to each other are moved apart so every logo shows
          const at: number[] = []
          for (const g of goals) at.push(Math.max(12, X(minOf(g)), (at[at.length - 1] ?? -99) + 23))
          for (let i = at.length - 1, max = W - 12; i >= 0; i--, max = at[i + 1] - 23) at[i] = Math.min(at[i], max)
          return (
            <svg className={styles.svg} viewBox={`0 0 ${W} ${ht + 22}`} role="img" aria-label="Skott på mål, fem minuter i taget">
              {slots.map((s) => <g key={s.k}>
                <rect className={styles.slot} x={s.x} y="0" width={s.w} height={ht} rx="12" /><rect className={styles.line} x={s.x} y={mid - 1} width={s.w} height="2" />
                <text className={styles.axis} x={s.x + s.w / 2} y={ht + 17} textAnchor="middle">{s.w < 60 ? 'ÖT' : PERIOD[s.k]}</text>
              </g>)}
              {blocks.map((b, i) => <g key={i}>{bar(b.home, i, true)}{bar(b.away, i, false)}</g>)}
              {now != null && <rect className={styles.now} x={X(now) - 1.5} y="0" width="3" height={ht} rx="1.5" />}
              {goals.map((g, i) => <GoalMark key={i} d={d} g={g} x={at[i]} y={mid} r={12} />)}
            </svg>
          )
        }}
      </Fit>
    </div>
  )
}

// Vinstchans: the chart is a field the two teams share. The home side's colour fills it from the top as far as its chance of
// winning reaches, the away side's the rest, minute by minute; the time that is left is empty.
export function WinChart({ d }: { d: GameDetails }) {
  const { core, tName } = useData()
  useTheme()
  const { pts, end, now } = winSeries(d, core.model), [hc, ac] = pairColors(d.home, d.away)
  const minutes = Math.max(3600, end) > 3600 ? 65 : 60, p = Math.round(now * 100)
  return (
    <div className={styles.wrap}>
      <Head d={d} h={<><RollNumber id={`wp-${d.id}h`} value={p} /><small> %</small></>} a={<><RollNumber id={`wp-${d.id}a`} value={100 - p} /><small> %</small></>} mid="" />
      <Fit>
        {(W) => {
          const { X, slots } = timeline(W, minutes), H = W < 520 ? 200 : 260
          const at = pts.map((q) => ({ x: X(q.t / 60), y: q.p * H, q })), stop = X(end / 60)
          const line = at.map((a) => `L${a.x.toFixed(1)} ${a.y.toFixed(1)}`).join('')
          return (
            <svg className={styles.svg} viewBox={`0 0 ${W} ${H + 24}`} role="img" aria-label="Vinstchans under matchen">
              <defs><clipPath id="wp-field">{slots.map((s) => <rect key={s.k} x={s.x} y="0" width={s.w} height={H} rx="12" />)}</clipPath></defs>
              {slots.map((s) => <g key={s.k}><rect className={styles.slot} x={s.x} y="0" width={s.w} height={H} rx="12" /><text className={styles.axis} x={s.x + s.w / 2} y={H + 19} textAnchor="middle">{s.w < 60 ? 'ÖT' : PERIOD[s.k]}</text></g>)}
              <g clipPath="url(#wp-field)">
                <g className={styles.wipe}>
                  <rect x="0" y="0" width={stop} height={H} style={{ fill: ac }} />
                  <path d={`M0 0${line}L${stop.toFixed(1)} 0Z`} style={{ fill: hc }} />
                </g>
                <line className={styles.fifty} x1="0" x2={W} y1={H / 2} y2={H / 2} />
              </g>
              {d.live && <rect className={styles.now} x={stop - 1.5} y="-4" width="3" height={H + 8} rx="1.5" />}
              {at.filter((a) => a.q.goal).map((a, i) => <GoalMark key={i} d={d} g={a.q.goal!} x={Math.max(15, Math.min(W - 15, a.x))} y={Math.max(17, Math.min(H - 17, a.y))} label={`${tName(d.home)} ${Math.round(a.q.p * 100)} %`} />)}
            </svg>
          )
        }}
      </Fit>
    </div>
  )
}
