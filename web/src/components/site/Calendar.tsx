import { pick, t } from '@/i18n'
import { useMemo, useState } from 'react'
import { useData } from '@/data/context'
import { dateParts, todayStr } from '@/lib/format'
import { type Game } from '@/lib/types'
import { RoundButton } from './Panel'
import { TeamBadge } from './TeamBadge'
import styles from './Calendar.module.css'

const MONTH = ['Januari', 'Februari', 'Mars', 'April', 'Maj', 'Juni', 'Juli', 'Augusti', 'September', 'Oktober', 'November', 'December']
const WEEK = { sv: ['M', 'T', 'O', 'T', 'F', 'L', 'S'], en: ['M', 'T', 'W', 'T', 'F', 'S', 'S'] }
const pad = (n: number) => String(n).padStart(2, '0')

// The season month by month. A game day is a tile that opens that day in Matcher, with a dot per game; a day the given
// team plays is in the accent colour with the opponent's logo on its edge. The chosen day (else today) is solid.
export function Calendar({ team, day }: { team?: string | null; day?: string }) {
  const { games, tName } = useData()
  const byDay = useMemo(() => {
    const m = new Map<string, Game[]>()
    for (const g of games) { const d = g.start.slice(0, 10); m.set(d, [...(m.get(d) || []), g]) }
    return m
  }, [games])
  const months = useMemo(() => [...new Set([...byDay.keys()].map((d) => d.slice(0, 7)))].sort(), [byDay])
  const today = todayStr()
  // Opens on the chosen day's month, else this month, else the nearest one with games
  const first = (day || today).slice(0, 7)
  const start = months.includes(first) ? first : months.find((m) => m > first) || months[months.length - 1]
  const [picked, setPicked] = useState<{ from: string; month: string } | null>(null)
  const month = picked?.from === start ? picked.month : start
  if (!month) return null

  const i = months.indexOf(month), { y, m, wd } = dateParts(`${month}-01`)
  const step = (to: string) => setPicked({ from: start, month: to })
  const blanks = (wd + 6) % 7, days = new Date(y, m, 0).getDate()
  return (
    <div className={styles.cal}>
      <div className={styles.head}>
        <RoundButton icon="left" label="Föregående månad" disabled={i <= 0} onClick={() => step(months[i - 1])} />
        <b>{MONTH[m - 1]}</b>
        <RoundButton icon="right" label="Nästa månad" disabled={i >= months.length - 1} onClick={() => step(months[i + 1])} />
      </div>
      <div className={styles.grid}>
        {pick(WEEK.sv, WEEK.en).map((w, k) => <span key={k} translate="no" className={styles.wd} aria-hidden="true">{w}</span>)}
        {Array.from({ length: days }, (_, k) => {
          const d = `${month}-${pad(k + 1)}`, list = byDay.get(d) || [], mine = team ? list.find((g) => g.home === team || g.away === team) : undefined
          const opp = mine && (mine.home === team ? mine.away : mine.home)
          const cls = [styles.day, list.length ? styles.has : '', mine ? styles.mine : '', d === (day || today) ? styles.on : ''].join(' ')
          const inner = <>
            {opp ? <span className={styles.opp}><TeamBadge code={opp} /></span>
              : list.length > 0 && <span className={styles.dots} aria-hidden="true">{list.map((g) => <i key={g.id} />)}</span>}
            <span className="num">{k + 1}</span>
          </>
          const at = k === 0 ? { gridColumnStart: blanks + 1 } : undefined
          const title = opp ? `${tName(mine!.home)} – ${tName(mine!.away)}` : `${list.length} ${list.length === 1 ? 'match' : 'matcher'}`
          return list.length
            ? <a key={d} className={cls} style={at} href={`#/matcher/${d}`} title={title} aria-label={`${k + 1} ${t(MONTH[m - 1].toLowerCase())}, ${title}`} aria-current={d === day ? 'date' : undefined}>{inner}</a>
            : <span key={d} className={cls} style={at}>{inner}</span>
        })}
      </div>
    </div>
  )
}
