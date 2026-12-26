import { useMemo } from 'react'
import { useData } from '@/data/context'
import { edgeFile, shotsOf, type Shot } from '@/data/edge'
import { useFile } from '@/data/loaders'
import { dec, posGroup, signed, sum } from '@/lib/format'
import { ordinal } from '@/lib/game'
import { at, HalfRink } from './HalfRink'
import { Panel } from './Panel'
import styles from './ShotProfile.module.css'

// The attacking zone in seven parts, in dm: out from the goal line, then sideways as the shooter sees it
const ZONES = [
  { name: 'Framför mål', x: [0, 45], y: [-40, 40] }, { name: 'Slottet', x: [45, 110], y: [-40, 40] },
  { name: 'Vänster sida', x: [0, 110], y: [-150, -40] }, { name: 'Höger sida', x: [0, 110], y: [40, 150] },
  { name: 'Långt ut till vänster', x: [110, 212], y: [-150, -50] }, { name: 'Långt ut', x: [110, 212], y: [-50, 50] }, { name: 'Långt ut till höger', x: [110, 212], y: [50, 150] },
] as const
const zoneOf = (s: Shot) => ZONES.findIndex((z) => s.x >= z.x[0] && s.x < z.x[1] && s.y >= z.y[0] && s.y < z.y[1])
const count = (shots: Shot[]) => { const n = ZONES.map(() => [0, 0]); for (const s of shots) { const z = zoneOf(s); if (z >= 0) { n[z][0]++; n[z][1] += s.g } } return n }
const MIN = 10 // shots before there is a profile to speak of

// Where a skater shoots from against others in the same position, or where a goalie saves more than the league does.
// The darker the part (lighter in the dark theme), the more above the league.
export function ShotProfile({ id }: { id: string }) {
  const { core, cur } = useData()
  const F = useFile(edgeFile)
  const E = F.state === 'ready' ? F.data : null
  const season = core.seasons[cur], me = season.skaters.find((p) => p.id === id), gk = !me
  const P = useMemo(() => {
    if (!E) return null
    const all = shotsOf(E).filter((s) => !s.en), mine = all.filter((s) => (gk ? s.gk : s.sh) === id)
    if (mine.length < MIN) return null
    const grp = new Map(season.skaters.map((p) => [p.id, posGroup(p.pos)]))
    const a = count(mine), b = count(gk ? all : all.filter((s) => s.sh && grp.get(s.sh) === grp.get(id)))
    const na = Math.max(1, sum(a.map((x) => x[0]))), nb = Math.max(1, sum(b.map((x) => x[0])))
    const zones = ZONES.map((z, i) => {
      const [n, g] = a[i], [ln, lg] = b[i]
      if (!gk) return { z, v: n / na, lg: ln / nb, up: (n / na) / Math.max(0.02, ln / nb) - 1, n }
      const v = n ? 1 - g / n : null, l = 1 - lg / Math.max(1, ln)
      return { z, v: n >= 5 ? v : null, lg: l, up: v == null ? 0 : (v - l) * 10, n }
    })
    // Value and place in SHL. Goalies are only ranked among those who have faced enough shots
    const rows = gk ? E.goalies : E.skaters, most = Math.max(...Object.values(E.goalies).map((r) => r[0]))
    const pool = Object.values(rows).filter((r) => !gk || r[0] >= most * 0.3), own = rows[id]
    const stat = (label: string, f: (r: number[]) => number, show: (v: number) => string) => ({ label, v: show(f(own)), place: pool.includes(own) ? 1 + pool.filter((r) => f(r) > f(own)).length : null })
    const sv = (n: number, g: number) => (n ? (1 - g / n) * 100 : 0)
    const stats = !own ? [] : gk
      ? [stat('Räddade mål över förväntan', (r) => r[2] - r[1], (v) => signed(v, 1)), stat('Rädd% farliga skott', (r) => sv(r[3], r[4]), (v) => dec(v, 1)),
        stat('Rädd% medelsvåra skott', (r) => sv(r[5], r[6]), (v) => dec(v, 1)), stat('Rädd% enkla skott', (r) => sv(r[7], r[8]), (v) => dec(v, 1))]
      : [stat('Förväntade mål (xG)', (r) => r[2], (v) => dec(v, 1)), stat('Mål över xG', (r) => r[1] - r[2], (v) => signed(v, 1)),
        stat('Farliga skott', (r) => r[3], String), stat('Skott på mål', (r) => r[0], String)]
    return { zones, stats }
  }, [E, id, gk, season])
  if (!P) return null
  return (
    <Panel title={gk ? 'Räddningar per område' : 'Skottprofil'}>
      <div className={styles.wrap}>
        <div>
          <HalfRink depth={212} label={gk ? 'Räddningsprocent per område' : 'Andel av skotten per område'}>
            <defs><clipPath id="sp-ice"><path d="M0 252V85A85 85 0 0 1 85 0H215A85 85 0 0 1 300 85V252Z" /></clipPath></defs>
            <g clipPath="url(#sp-ice)">
              {P.zones.map(({ z, v, lg, up, n }) => {
                const p = at({ x: z.x[0], y: z.y[0] }), w = z.y[1] - z.y[0], h = z.x[1] - z.x[0], k = v == null ? 0 : Math.round(Math.max(4, Math.min(90, 28 + up * 48))), strong = k > 42
                const pct = (x: number) => `${dec(x * 100, gk ? 1 : 0)} %`
                return (
                  <g key={z.name}>
                    <rect x={p.cx + 1.5} y={p.cy + 1.5} width={w - 3} height={h - 3} rx="9" style={{ fill: `color-mix(in srgb, var(--text) ${k}%, var(--tile))` }}><title>{`${z.name}: ${v == null ? '–' : pct(v)}, ligan ${pct(lg)} (${n} skott)`}</title></rect>
                    <text className={`${styles.v} ${strong ? styles.strong : ''}`} x={p.cx + w / 2} y={p.cy + h / 2 + (h > 60 ? 0 : 5)} textAnchor="middle">{v == null ? '–' : dec(v * 100, 0)}{!gk && v != null && <tspan> %</tspan>}</text>
                    {h > 60 && <text className={`${styles.l} ${strong ? styles.strong : k > 14 ? styles.mid : ''}`} x={p.cx + w / 2} y={p.cy + h / 2 + 16} textAnchor="middle">SHL {dec(lg * 100, 0)}</text>}
                  </g>
                )
              })}
            </g>
          </HalfRink>
          <div className={styles.key}><span>Under ligan</span><i /><i /><i /><i /><span>Över ligan</span></div>
        </div>
        <dl className={styles.stats}>{P.stats.map((s) => <div key={s.label}><dt>{s.label}</dt><dd className="num">{s.v}</dd><dd className={styles.place}>{s.place ? `${ordinal(s.place)} i SHL` : ''}</dd></div>)}</dl>
      </div>
    </Panel>
  )
}
