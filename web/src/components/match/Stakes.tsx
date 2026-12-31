import type { CSSProperties } from 'react'
import styles from '@/components/charts/Odds.module.css'
import { Panel } from '@/components/site/Panel'
import { TeamBadge } from '@/components/site/TeamBadge'
import { useData } from '@/data/context'
import { fmtDay, oddsTxt, signed } from '@/lib/format'
import { stakesOf } from '@/lib/stakes'
import { pairColors } from '@/lib/teams'
import { isFinal, type Game } from '@/lib/types'

const ASK = { 'Topp 6': 'Chans att nå topp 6', Slutspel: 'Chans att nå slutspel', 'SHL-kval': 'Risk att hamna i SHL-kval' } as const

// The game's page before it starts: the season chance that matters most to each team, today and after a win or a loss here
export function Stakes({ g }: { g: Game }) {
  const { core, tName } = useData()
  const list = stakesOf(g, core.sim), pair = pairColors(g.home, g.away)
  if (!list.length) return null
  return (
    <Panel title="Så mycket betyder matchen">
      <div className={styles.stakes}>
        {list.map((s) => {
          const now = Math.round(s.now * 100)
          return (
            <div key={s.code} className={styles.stake} style={{ '--bar': pair[s.code === g.home ? 0 : 1] } as CSSProperties}>
              <div className={styles.stakeHead}><TeamBadge code={s.code} size="md" /><span><b>{tName(s.code)}</b><small>{ASK[s.kind]}</small></span></div>
              {([['Idag', s.now], ['Vid vinst', s.win], ['Vid förlust', s.loss]] as const).map(([k, v], i) => {
                const by = Math.round(v * 100) - now
                return (
                  <div key={k} className={`${styles.stakeRow} ${i ? '' : styles.today}`}>
                    <span>{k}</span><i className={styles.stakeBar}><i style={{ width: `${v * 100}%` }} /></i>
                    <b className="num">{oddsTxt(v)}</b><small className="num">{i && by ? signed(by).replace('-', '−') : ''}</small>
                  </div>
                )
              })}
            </div>
          )
        })}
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
