import { useData } from '@/data/context'
import { dec, pctTxt } from '@/lib/format'
import { ordinal } from '@/lib/game'
import type { Standing } from '@/lib/types'
import { useNarrow } from '@/lib/useNarrow'
import { Fit } from './Fit'

// Team label on the left of a chart row: the name (code on phones) and the logo
function RowLabel({ code, left, y }: { code: string; left: number; y: number }) {
  const { teams, tName, fav } = useData()
  const narrow = useNarrow()
  return (
    <>
      <text x={left - 32} y={y + 4.5} textAnchor="end" fontSize="14.5" style={{ fill: 'var(--text)', fontWeight: code === fav ? 700 : 500 }}>{narrow ? code : tName(code)}</text>
      {teams[code]?.logo && <image href={teams[code].logo} x={left - 26} y={y - 10} width="20" height="20" />}
    </>
  )
}

// Poängprognos: projected points after 52 rounds, the bar the middle 80 % of outcomes and the dot the average
export const PointsRange = ({ rows }: { rows: Standing[] }) => <Fit>{(w) => <PointsRangeAt rows={rows} W={w} />}</Fit>
function PointsRangeAt({ rows, W }: { rows: Standing[]; W: number }) {
  const { core, tName, fav } = useData()
  const narrow = useNarrow()
  const rowH = narrow ? 30 : 34, left = narrow ? 84 : 176, right = narrow ? 6 : 8, top = 22, H = top + rows.length * rowH + 6
  const S = core.sim
  const lo = Math.min(...rows.map((r) => S[r.code].lo)), hi = Math.max(...rows.map((r) => S[r.code].hi))
  const minX = Math.floor(lo / 10) * 10, maxX = Math.ceil(hi / 10) * 10, step = narrow && maxX - minX > 60 ? 20 : 10
  const x = (v: number) => left + (v - minX) / (maxX - minX || 1) * (W - left - right)
  const ticks = []
  for (let t = minX; t <= maxX; t += step) ticks.push(t)
  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Poängprognos">
      {ticks.map((t) => (
        <g key={t}>
          <line x1={x(t)} x2={x(t)} y1={top - 4} y2={top + rows.length * rowH} style={{ stroke: 'var(--line)' }} />
          <text x={x(t)} y={top - 8} textAnchor="middle" fontSize="12.5" style={{ fill: 'var(--faint)' }}>{t}</text>
        </g>
      ))}
      {rows.map((r, i) => {
        const s = S[r.code], y = top + i * rowH + rowH / 2
        return (
          <g key={r.code}>
            <RowLabel code={r.code} left={left} y={y} />
            <line x1={x(s.lo)} x2={x(s.hi)} y1={y} y2={y} style={{ stroke: r.code === fav ? 'var(--accent)' : 'color-mix(in srgb, var(--text) 24%, var(--panel))' }} strokeWidth="12" strokeLinecap="round" />
            <circle cx={x(s.proj)} cy={y} r="6" style={{ fill: 'var(--text)' }}><title>{`${tName(r.code)}: ${dec(s.proj, 0)} poäng (${s.lo}–${s.hi})`}</title></circle>
          </g>
        )
      })}
    </svg>
  )
}

// Slutplacering: the chance of finishing in each place, one cell per position, all 14 visible without scrolling
export const FinalPlacing = ({ rows }: { rows: Standing[] }) => <Fit>{(w) => <FinalPlacingAt rows={rows} W={w} />}</Fit>
function FinalPlacingAt({ rows, W }: { rows: Standing[]; W: number }) {
  const { core, codes, tName } = useData()
  const narrow = useNarrow()
  const rowH = narrow ? 30 : 34, left = narrow ? 84 : 176, right = narrow ? 6 : 8, top = 22, H = top + rows.length * rowH + 6
  const n = codes.length, cell = (W - left - right) / n
  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Slutplacering">
      {Array.from({ length: n }, (_, k) => (
        <text key={k} x={left + k * cell + cell / 2} y={top - 8} textAnchor="middle" fontSize="12.5" style={{ fill: 'var(--faint)' }}>{k + 1}</text>
      ))}
      {rows.map((r, i) => {
        const y = top + i * rowH + rowH / 2
        return (
          <g key={r.code}>
            <RowLabel code={r.code} left={left} y={y} />
            {core.sim[r.code].rank.map((p, k) => {
              const c = k < 10 ? 'var(--text)' : k >= 12 ? 'var(--bad)' : 'var(--faint)', x0 = left + k * cell
              return (
                <g key={k}>
                  <rect x={x0 + 1} y={y - rowH / 2 + 2} width={cell - 2} height={rowH - 4} rx="6" style={{ fill: c, fillOpacity: p < 0.005 ? 0.05 : Math.min(0.62, 0.08 + p * 1.1) }}>
                    <title>{`${tName(r.code)} slutar ${ordinal(k + 1)}: ${pctTxt(p, 1)}`}</title>
                  </rect>
                  {p >= 0.05 && <text x={x0 + cell / 2} y={y + 4} textAnchor="middle" fontSize={narrow ? 11 : 13} fontWeight="600" style={{ fill: 'var(--text)' }}>{Math.round(p * 100)}</text>}
                </g>
              )
            })}
          </g>
        )
      })}
    </svg>
  )
}

