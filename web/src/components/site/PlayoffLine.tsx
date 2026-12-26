import { Fragment, useMemo, type CSSProperties } from 'react'
import { useData } from '@/data/context'
import { oddsTxt, signed } from '@/lib/format'
import { liveTable } from '@/lib/liveTable'
import styles from './PlayoffLine.module.css'
import { TeamBadge } from './TeamBadge'

const PLACES = 10 // the last place that plays on

// Slutspelsstrecket: the table right now with the line after tenth place. Every team has its distance to the line in points (to
// the best team outside, or up to the last one inside) and its chance of the playoffs, which is also how far the row is filled.
export function PlayoffLine() {
  const { core, games, fav, tName } = useData()
  const rows = useMemo(() => liveTable(core, games), [core, games])
  const inside = rows[PLACES - 1]?.pts ?? 0, outside = rows[PLACES]?.pts ?? 0
  return (
    <ol className={styles.list}>
      {rows.map((r, i) => {
        const p = core.sim[r.code].top10, gap = r.pts - (i < PLACES ? outside : inside)
        return (
          <Fragment key={r.code}>
            {i === PLACES && <li className={styles.cut} role="separator" />}
            <li>
              <a className={`${styles.row} ${r.code === fav ? styles.fav : ''}`} href={`#/lag/${r.code}`} style={{ '--p': `${p * 100}%`, '--n': i } as CSSProperties}>
                <span className={`${styles.rank} num`}>{r.rank}</span><TeamBadge code={r.code} size="md" /><b>{tName(r.code)}</b>
                <span className={`${styles.gap} num`} title="Poäng till strecket">{gap ? signed(gap) : '±0'} p</span>
                <span className={`${styles.chance} num`} title="Chans till slutspel">{oddsTxt(p)}</span>
              </a>
            </li>
          </Fragment>
        )
      })}
    </ol>
  )
}
