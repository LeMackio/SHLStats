import { useData } from '@/data/context'
import { fmtDay } from '@/lib/format'
import { onCard } from '@/lib/teams'
import type { Game } from '@/lib/types'
import styles from './ResultRow.module.css'
import { Surface, TeamBadge } from './TeamBadge'

// The latest results: the first game large in the accent colour, the others as slabs beside it
export function ResultRow({ games }: { games: Game[] }) {
  const { fav, tName } = useData()
  return (
    <div className={styles.wrap}>
      <div className={styles.grid}>
        {games.map((g, i) => (
          <Surface.Provider key={g.id} value={!i && fav ? onCard(fav) : null}><a className={`${styles.g} ${i ? '' : styles.first}`} href={`/match/${g.id}`}>
            <small>{fmtDay(g.start)}{g.so ? ' · Straffar' : g.ot ? ' · Övertid' : ''}</small>
            <span className={styles.teams}>
              {([[g.home, g.hs!, g.as!], [g.away, g.as!, g.hs!]] as const).map(([c, us, them]) => (
                <span key={c} className={`${styles.t} ${us < them ? styles.lost : ''}`}><TeamBadge code={c} size="md" /><b>{tName(c)}</b><span className="num">{us}</span></span>
              ))}
            </span>
          </a></Surface.Provider>
        ))}
      </div>
    </div>
  )
}
