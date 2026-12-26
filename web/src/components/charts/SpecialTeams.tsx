import { motion, useReducedMotion } from 'motion/react'
import { useState, type CSSProperties } from 'react'
import { Seg } from '@/components/site/Layout'
import { Empty } from '@/components/site/Panel'
import { TeamBadge } from '@/components/site/TeamBadge'
import { useData } from '@/data/context'
import { dec, sum } from '@/lib/format'
import { useNarrow } from '@/lib/useNarrow'
import styles from './SpecialTeams.module.css'

type Row = { code: string; name: string; pp: number | null; pk: number | null }
const mean = (v: number[]) => (v.length ? sum(v) / v.length : 0)

// Power play and penalty kill per team, ordered by either or by both together: the rows glide to their new places. The
// penalty kill's bar starts at 50 %, since every team kills most penalties.
export function SpecialTeams({ rows }: { rows: Row[] }) {
  const { fav } = useData()
  const narrow = useNarrow(), reduced = useReducedMotion()
  const [by, setBy] = useState<'both' | 'pp' | 'pk'>('both')
  const list = rows.filter((r): r is Row & { pp: number; pk: number } => r.pp != null && r.pk != null)
    .sort((a, b) => (by === 'both' ? b.pp + b.pk - a.pp - a.pk : b[by] - a[by]))
  if (!list.length) return <Empty>Inga spelade matcher ännu.</Empty>
  const ppMax = Math.max(0.01, ...list.map((r) => r.pp)) * 1.05
  const at = { pp: (v: number) => `${v / ppMax * 100}%`, pk: (v: number) => `${Math.max(0, (v - 0.5) / 0.5) * 100}%` }
  const avg = { pp: mean(list.map((r) => r.pp)), pk: mean(list.map((r) => r.pk)) }
  const cell = (k: 'pp' | 'pk', v: number) => (
    <span className={styles.cell}>
      <span className={styles.track} style={{ '--w': at[k](v), '--avg': at[k](avg[k]) } as CSSProperties} title={`Snittet i ligan: ${dec(avg[k] * 100, 1)} %`}><i /></span>
      <b className="num">{dec(v * 100, 1)}</b>
    </span>
  )
  return (
    <>
      <Seg id="st-by" label="Ordna efter" value={by} onChange={setBy} options={[['both', 'Båda'], ['pp', 'Powerplay'], ['pk', 'Boxplay']]} />
      <div className={styles.wrap}>
        <div className={styles.head}><span>Lag</span><span>Powerplay %</span><span>Boxplay %</span></div>
        <ol className={styles.list}>
          {list.map((r) => (
            <motion.li key={r.code} layout={reduced ? false : 'position'} transition={{ type: 'spring', stiffness: 380, damping: 36 }}>
              <a className={`${styles.row} ${r.code === fav ? styles.fav : ''}`} href={`#/lag/${r.code}`}><TeamBadge code={r.code} size="md" /><b>{narrow ? r.code : r.name}</b>{cell('pp', r.pp)}{cell('pk', r.pk)}</a>
            </motion.li>
          ))}
        </ol>
      </div>
    </>
  )
}
