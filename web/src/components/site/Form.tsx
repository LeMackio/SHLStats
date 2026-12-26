import { useData } from '@/data/context'
import { resultFor } from '@/lib/game'
import { isFinal } from '@/lib/types'
import styles from './Form.module.css'
import { TeamBadge } from './TeamBadge'

const WORD = { v: 'Vinst', ov: 'Vinst efter övertid/straffar', of: 'Förlust efter övertid/straffar', f: 'Förlust' }

// The last games, oldest first: the opponent's logo and the score seen from this team
export function Form({ code, n = 5 }: { code: string; n?: number }) {
  const { games, tName } = useData()
  const last = games.filter((g) => isFinal(g) && (g.home === code || g.away === code)).slice(-n)
  if (!last.length) return <span className="faint">Inga matcher än</span>
  return (
    <span className={styles.row}>
      {last.map((g) => {
        const r = resultFor(g, code), home = g.home === code, opp = home ? g.away : g.home, score = home ? `${g.hs}–${g.as}` : `${g.as}–${g.hs}`
        const label = `${WORD[r]} · ${tName(opp)} · ${score}`
        return (
          <a key={g.id} className={`${styles.g} ${r === 'v' || r === 'ov' ? styles.win : ''}`} href={`#/match/${g.id}`} title={label} aria-label={label}>
            <TeamBadge code={opp} /><b className="num">{score}</b><i />
          </a>
        )
      })}
    </span>
  )
}
