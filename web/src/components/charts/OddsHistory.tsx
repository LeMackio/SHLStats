import { useState } from 'react'
import { t } from '@/i18n'
import { Seg } from '@/components/site/Layout'
import { TeamBadge } from '@/components/site/TeamBadge'
import { useData } from '@/data/context'
import { dec, fmtDay, MONTHS, oddsTxt } from '@/lib/format'
import { Fit } from './Fit'
import styles from './Odds.module.css'

type Kind = 'top10' | 'top6' | 'gold' | 'proj'
const AT: Record<Kind, number> = { top6: 0, top10: 1, gold: 2, proj: 3 } // the places in core.history

// The odds after every matchday of the season: one team's line in front of the others'. With a code it is that team's card;
// without, the team is picked above the chart. The latest day is read out until the pointer is on another.
export function OddsHistory({ code }: { code?: string }) {
  const { core, codes, fav, tName } = useData()
  const [kind, setKind] = useState<Kind>('top10')
  const [picked, setPicked] = useState<string | null>(null)
  const [day, setDay] = useState<number | null>(null)
  const days = Object.keys(core.history).sort()
  if (days.length < 2) return null
  const c = code ?? picked ?? (fav && codes.includes(fav) ? fav : core.standings[0].code)
  const val = (d: string, x: string) => core.history[d].t[x]?.[AT[kind]] ?? 0
  const show = (v: number) => (kind === 'proj' ? `${dec(v, 0)} p` : oddsTxt(v))
  const all = days.flatMap((d) => codes.map((x) => val(d, x)))
  const top = kind === 'proj' ? Math.ceil(Math.max(...all) / 10) * 10 : kind === 'gold' ? Math.min(1, Math.ceil(Math.max(...all) * 10) / 10) : 1
  const low = kind === 'proj' ? Math.floor(Math.min(...all) / 10) * 10 : 0
  const i = Math.min(day ?? days.length - 1, days.length - 1), ms = days.map((d) => Date.parse(d)), span = ms[ms.length - 1] - ms[0]
  return (
    <div className={styles.hist}>
      {!code && (
        <div className={styles.teams} role="group" aria-label="Välj lag">
          {core.standings.map((r) => <button key={r.code} type="button" aria-pressed={r.code === c} aria-label={tName(r.code)} title={tName(r.code)} onClick={() => setPicked(r.code)}><TeamBadge code={r.code} size="md" /></button>)}
        </div>
      )}
      <div className={styles.histHead}>
        <div><b className="num">{show(val(days[i], c))}</b><span>{!code && <>{tName(c)} · </>}{fmtDay(days[i])}</span></div>
        <Seg label="Oddsen över tid" value={kind} onChange={setKind} options={[['top10', 'Slutspel'], ['top6', 'Topp 6'], ['gold', 'SM-guld'], ['proj', 'Poäng']]} />
      </div>
      <Fit>
        {(W) => {
          const H = Math.max(200, Math.min(320, W * (code ? 0.5 : 0.4))), R = 44, B = 24, T = 8
          const X = (k: number) => 4 + (ms[k] - ms[0]) / span * (W - R - 4), Y = (v: number) => T + (1 - (v - low) / (top - low)) * (H - B - T)
          const line = (x: string) => days.map((d, k) => `${k ? 'L' : 'M'}${X(k).toFixed(1)} ${Y(val(d, x)).toFixed(1)}`).join('')
          const near = (e: React.PointerEvent<SVGSVGElement>) => {
            const r = e.currentTarget.getBoundingClientRect(), px = (e.clientX - r.left) / r.width * W
            setDay(days.reduce((a, _, k) => (Math.abs(X(k) - px) < Math.abs(X(a) - px) ? k : a), 0))
          }
          return (
            <svg className={styles.svg} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${tName(c)}: ${show(val(days[days.length - 1], c))}`} onPointerMove={near} onPointerDown={near} onPointerLeave={() => setDay(null)}>
              {[0, 0.5, 1].map((p) => {
                const v = low + p * (top - low)
                return <g key={p}><line className={styles.grid} x1="0" x2={W - R} y1={Y(v)} y2={Y(v)} /><text className={styles.lbl} x={W} y={Y(v) + 4} textAnchor="end">{kind === 'proj' ? dec(v, 0) : `${Math.round(v * 100)} %`}</text></g>
              })}
              {days.map((d, k) => (k && d.slice(5, 7) !== days[k - 1].slice(5, 7) ? <text key={d} className={styles.lbl} x={X(k)} y={H - 5}>{t(MONTHS[+d.slice(5, 7) - 1])}</text> : null))}
              {codes.filter((x) => x !== c).map((x) => <path key={x} className={styles.other} d={line(x)} />)}
              <path key={`${c}${kind}`} className={styles.line} pathLength="1" d={line(c)} />
              <circle className={styles.dot} cx={X(i)} cy={Y(val(days[i], c))} r="6" />
            </svg>
          )
        }}
      </Fit>
    </div>
  )
}
