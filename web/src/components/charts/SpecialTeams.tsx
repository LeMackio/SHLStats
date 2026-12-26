import { motion, useReducedMotion } from 'motion/react'
import { useState, type CSSProperties } from 'react'
import { Seg } from '@/components/site/Layout'
import { Empty } from '@/components/site/Panel'
import { TeamBadge } from '@/components/site/TeamBadge'
import { useData } from '@/data/context'
import { pctTxt, sum } from '@/lib/format'
import styles from './SpecialTeams.module.css'

// Power play or penalty kill, one at a time: every team from best to worst with its share, a bar and the goals behind it.
// The league's average is a row of its own, so it is plain which teams are above it. Rows glide when you switch.
export function SpecialTeams() {
  const { core, codes, fav, tName } = useData()
  const reduced = useReducedMotion()
  const [kind, setKind] = useState<'pp' | 'pk'>('pp'), pp = kind === 'pp'
  const teams = codes.map((code) => { const t = core.teamStats[code]; return { code, goals: (pp ? t?.ppg : t?.ppga) ?? 0, of: (pp ? t?.ppo : t?.pko) ?? 0 } }).filter((r) => r.of > 0)
  if (!teams.length) return <Empty>Inga spelade matcher ännu.</Empty>
  const rate = (goals: number, of: number) => (pp ? goals / of : 1 - goals / of)
  const avg = rate(sum(teams.map((r) => r.goals)), sum(teams.map((r) => r.of)))
  const list = teams.map((r) => ({ ...r, v: rate(r.goals, r.of) })).sort((a, b) => b.v - a.v)
  const top = pp ? list[0].v || 1 : 1, above = list.filter((r) => r.v >= avg).length
  const move = { layout: reduced ? false as const : 'position' as const, transition: { type: 'spring' as const, stiffness: 380, damping: 36 } }
  const bar = (v: number) => <span className={styles.track} style={{ '--w': `${v / top * 100}%` } as CSSProperties}><i /></span>
  const rows = list.map((r) => (
    <motion.li key={r.code} {...move}>
      <a className={`${styles.row} ${r.code === fav ? styles.fav : ''}`} href={`#/lag/${r.code}`}>
        <span className={`${styles.rank} num`}>{list.findIndex((x) => x.v === r.v) + 1}</span><TeamBadge code={r.code} size="md" /><b className={styles.name}>{tName(r.code)}</b><b className={styles.code}>{r.code}</b>
        {bar(r.v)}<small className={styles.count}>{pp ? `${r.goals} mål på ${r.of}` : `${r.goals} insläppta på ${r.of}`}</small><strong className="num">{pctTxt(r.v, 1)}</strong>
      </a>
    </motion.li>
  ))
  rows.splice(above, 0, (
    <motion.li key="avg" {...move}><div className={`${styles.row} ${styles.avg}`}><b>Snittet i ligan</b>{bar(avg)}<strong className="num">{pctTxt(avg, 1)}</strong></div></motion.li>
  ))
  return (
    <>
      <Seg id="st-by" label="Visa" value={kind} onChange={setKind} options={[['pp', 'Powerplay'], ['pk', 'Boxplay']]} />
      <div className={styles.wrap}><ol className={styles.list}>{rows}</ol></div>
    </>
  )
}
