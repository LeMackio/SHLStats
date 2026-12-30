import { Avatar } from '@/components/site/TeamBadge'
import { Panel } from '@/components/site/Panel'
import { shortName } from '@/lib/stats'
import type { TeamLine } from '@/lib/types'
import styles from './TeamLines.module.css'

// Which forwards and defenders have played together the most this season, and the goals for and against with all of them on the ice
export function TeamLines({ title, rows, team, n }: { title: string; rows?: TeamLine[]; team: string; n: number }) {
  if (!rows?.length) return null
  return (
    <Panel title={title}>
      <div className={styles.head}><span>Matcher</span><span title="Gjorda och insläppta mål i lika styrka när alla i kedjan är på isen">Mål</span></div>
      <ol className={styles.list}>
        {rows.slice(0, n).map(([ids, names, gp, gf, ga]) => (
          <li key={ids.join()}>
            <span className={styles.faces}>{ids.map((id, i) => <Avatar key={id} id={id} name={names[i]} team={team} />)}</span>
            <span className={styles.names}>{ids.map((id, i) => <a key={id} href={`/spelare/${encodeURIComponent(id)}`}>{shortName(names[i])}</a>)}</span>
            <b className="num">{gp}</b>
            <span className={styles.goals}><b className="num">{gf}–{ga}</b><span className={styles.track}>{gf + ga > 0 && <i style={{ width: `${gf / (gf + ga) * 100}%` }} />}</span></span>
          </li>
        ))}
      </ol>
    </Panel>
  )
}
