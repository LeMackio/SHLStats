import { useState } from 'react'
import { useData } from '@/data/context'
import { oddsTxt } from '@/lib/format'
import type { Sim } from '@/lib/types'
import { ArrowLink, RoundButton } from './Panel'
import { TeamBadge } from './TeamBadge'
import styles from './GoldRoad.module.css'

const STAGES: [string, (s: Sim) => number][] = [
  ['Slutspel', (s) => s.top10], ['Semifinal', (s) => s.semi], ['Final', (s) => s.final], ['SM-guld', (s) => s.gold],
]

// One team's way to the gold as a funnel: its chance to reach each stage, narrower for every step. Opens on the followed
// team, else the favourite; the arrows go through the teams from the best gold odds down.
export function GoldRoad() {
  const { core, codes, fav, tName } = useData()
  const order = [...codes].sort((a, b) => core.sim[b].gold - core.sim[a].gold)
  const [pick, setPick] = useState<string | null>(null)
  const code = pick || (fav && core.sim[fav] ? fav : order[0]), i = order.indexOf(code), s = core.sim[code]
  const step = (d: number) => setPick(order[(i + d + order.length) % order.length])
  return (
    <div className={styles.road}>
      <div className={styles.head}>
        <RoundButton icon="left" label="Föregående lag" onClick={() => step(-1)} />
        <a className={styles.team} href={`#/lag/${code}`}><TeamBadge code={code} size="md" /><b>{tName(code)}</b></a>
        <RoundButton icon="right" label="Nästa lag" onClick={() => step(1)} />
      </div>
      <ol className={styles.steps}>
        {STAGES.map(([label, get], k) => (
          <li key={label} style={{ '--in': k } as React.CSSProperties}>
            <span><small>{label}</small><b className="num">{get(s) > 0 ? oddsTxt(get(s)) : '0 %'}</b></span>
            {k === STAGES.length - 1 && <ArrowLink href="#/tabell/odds" label="Alla odds" />}
          </li>
        ))}
      </ol>
    </div>
  )
}
