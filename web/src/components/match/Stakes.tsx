import type { CSSProperties } from 'react'
import styles from '@/components/charts/Odds.module.css'
import { Panel } from '@/components/site/Panel'
import { TeamBadge } from '@/components/site/TeamBadge'
import { useData } from '@/data/context'
import { fmtDay, oddsTxt } from '@/lib/format'
import { stakesOf } from '@/lib/stakes'
import { isFinal, type Game } from '@/lib/types'

// The game's page before it starts: where each team's season stands after a win, an overtime loss and a loss
export function Stakes({ g }: { g: Game }) {
  const { core, tName } = useData()
  const list = stakesOf(g, core.sim)
  if (!list.length) return null
  return (
    <Panel title="Det här står på spel">
      <div className={styles.stakes}>
        {list.map((s) => (
          <div key={s.code} className={styles.stake}>
            <div className={styles.stakeHead}><TeamBadge code={s.code} size="md" /><b>{tName(s.code)}</b><span>{s.kind} <b className="num">{oddsTxt(s.now)}</b></span></div>
            <dl>{([['Vinst', s.win], ['Förlust ÖT', s.otl], ['Förlust', s.loss]] as const).map(([k, v]) => <div key={k}><dt>{k}</dt><dd className="num">{oddsTxt(v)}</dd></div>)}</dl>
          </div>
        ))}
      </div>
    </Panel>
  )
}

// The coming games that move the odds the most: for each team the span between a loss and a win
export function KeyGames() {
  const { core, games, fav } = useData()
  const list = games.filter((g) => !isFinal(g) && g.st).map((g) => ({ g, s: stakesOf(g, core.sim) }))
    .sort((a, b) => b.s[0].swing + b.s[1].swing - a.s[0].swing - a.s[1].swing).slice(0, 6)
  if (!list.length) return null
  return (
    <Panel title="Matcherna som betyder mest" className="wide">
      <div className={styles.keys}>
        {list.map(({ g, s }) => (
          <a key={g.id} className={styles.key} href={`/match/${g.id}`}>
            <small>{fmtDay(g.start)}</small>
            {s.map((x) => {
              const lo = Math.min(x.win, x.loss), hi = Math.max(x.win, x.loss)
              return (
                <span key={x.code} className={`${styles.span} ${x.code === fav ? styles.mine : ''}`}>
                  <TeamBadge code={x.code} size="md" /><b>{x.code}</b><small>{x.kind}</small>
                  <span className={styles.track}><i style={{ '--lo': `${lo * 100}%`, '--w': `${(hi - lo) * 100}%` } as CSSProperties} /></span>
                  <b className="num" title="Vid förlust och vid vinst">{Math.round(x.loss * 100)} → {oddsTxt(x.win)}</b>
                </span>
              )
            })}
          </a>
        ))}
      </div>
    </Panel>
  )
}
