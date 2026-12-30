import type { CSSProperties } from 'react'
import { Panel } from './Panel'
import { useData } from '@/data/context'
import { forecast } from '@/lib/forecast'
import { pick } from '@/i18n'
import type { Skater } from '@/lib/types'
import styles from './Forecast.module.css'

// Where the season's points are likely to end: what is already there, and the likely range on the same line
export function Forecast({ p, career }: { p: Skater; career: (string | number)[][] }) {
  const { core, games, cur } = useData()
  const f = forecast(p, career, core.seasons[cur].skaters, games, cur)
  if (!f) return null
  const at = (v: number) => `${v / (f.hi * 1.06) * 100}%`
  return (
    <Panel title="Prognos för säsongen">
      <div>
      <div className={styles.top}><b className="num">{f.pts}</b><span>poäng<small>{`troligen ${f.lo}–${f.hi}`}</small></span>
        <dl><div><dt>Mål</dt><dd className="num">{f.g}</dd></div><div><dt>{pick('Assist', 'Assists')}</dt><dd className="num">{f.a}</dd></div></dl></div>
      <div className={styles.track} style={{ '--now': at(p.pts), '--lo': at(f.lo), '--hi': at(f.hi), '--mid': at(f.pts) } as CSSProperties} aria-hidden="true"><i /><i /><i /></div>
      <div className={styles.scale} style={{ '--now': at(p.pts) } as CSSProperties}><span>{p.pts} i dag</span></div>
      </div>
    </Panel>
  )
}
