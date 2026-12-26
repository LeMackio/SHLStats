import { useState, type CSSProperties } from 'react'
import { Avatar } from '@/components/site/TeamBadge'
import { Empty } from '@/components/site/Panel'
import { useData } from '@/data/context'
import { shortName } from '@/lib/stats'
import { useNarrow } from '@/lib/useNarrow'
import styles from './Bars.module.css'

export interface BarPlayer { id: string; name: string; team: string; v: number; sub?: string }

// Players by one number, each on a slab with a bar. Numbers below zero grow left from the zero line. The first rows show and a
// button opens the rest; the followed team's players have their bars in the accent.
export function PlayerBars({ rows, fmt, first = 10 }: { rows: BarPlayer[]; fmt: (v: number) => string; first?: number }) {
  const { fav } = useData()
  const narrow = useNarrow()
  const [all, setAll] = useState(false)
  if (!rows.length) return <Empty>Inga spelare med tillräckligt många matcher ännu.</Empty>
  const list = all ? rows : rows.slice(0, first)
  const lo = Math.min(0, ...list.map((r) => r.v)), hi = Math.max(0, ...list.map((r) => r.v)), span = hi - lo || 1
  const zero = -lo / span * 100
  return (
    <>
      <ol className={styles.list}>
        {list.map((r, i) => {
          const len = Math.abs(r.v) / span * 100
          return (
            <li key={r.id} style={{ '--n': Math.min(i, 20) } as CSSProperties}>
              <a className={`${styles.row} ${r.team === fav ? styles.fav : ''}`} href={`#/spelare/${encodeURIComponent(r.id)}`}>
                <span className={styles.who}><Avatar id={r.id} name={r.name} team={r.team} /><span><b>{narrow ? shortName(r.name) : r.name}</b><small>{[r.team, r.sub].filter(Boolean).join(' · ')}</small></span></span>
                <span className={`${styles.track} ${r.v < 0 ? styles.neg : ''}`} style={{ '--from': `${r.v < 0 ? zero - len : zero}%`, '--len': `${len}%`, '--origin': r.v < 0 ? 'right' : 'left', '--at': `${zero}%` } as CSSProperties}>
                  <i />{lo < 0 && <span className={styles.zero} />}
                </span>
                <span className={`${styles.val} num`}>{fmt(r.v)}</span>
              </a>
            </li>
          )
        })}
      </ol>
      {rows.length > first && <button className="more" aria-expanded={all} onClick={() => setAll(!all)}>{all ? 'Visa färre' : `Visa alla ${rows.length}`}</button>}
    </>
  )
}

// Plain labels with a bar and a number
export function Bars({ rows, fmt = String }: { rows: { label: string; v: number }[]; fmt?: (v: number) => string }) {
  const mx = Math.max(1e-9, ...rows.map((r) => r.v))
  return (
    <ol className={styles.list}>
      {rows.map((r, i) => (
        <li key={r.label} className={`${styles.row} ${styles.plain}`} style={{ '--n': i } as CSSProperties}>
          <span>{r.label}</span>
          <span className={styles.track} style={{ '--from': '0%', '--len': `${r.v / mx * 100}%` } as CSSProperties}><i /></span>
          <span className={`${styles.val} num`}>{fmt(r.v)}</span>
        </li>
      ))}
    </ol>
  )
}
