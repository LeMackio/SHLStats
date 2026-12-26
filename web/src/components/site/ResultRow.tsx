import { useData } from '@/data/context'
import { fmtDay } from '@/lib/format'
import type { Game } from '@/lib/types'
import { TeamBadge } from './TeamBadge'
import styles from './ResultRow.module.css'

// The latest results side by side: the first game large on a tilted accent card, the rest as narrow slabs.
export function ResultRow({ games }: { games: Game[] }) {
  const { tName } = useData()
  return (
    <div className={styles.row}>
      {games.map((g, i) => (
        <a key={g.id} className={i ? styles.slab : styles.big} href={`#/match/${g.id}`}>
          <span className={styles.top}>
            <small>{fmtDay(g.start)}{g.so ? ' · Str' : g.ot ? ' · ÖT' : ''}</small>
            <b>{tName(g.home)}<br />{tName(g.away)}</b>
          </span>
          <span className={styles.end}>
            <span className={`${styles.score} num`}>{g.hs}–{g.as}</span>
            <span className={styles.teams}><TeamBadge code={g.home} size="md" /><TeamBadge code={g.away} size="md" /></span>
          </span>
        </a>
      ))}
    </div>
  )
}
