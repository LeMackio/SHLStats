import { t } from '@/i18n'
import { useMemo, useState } from 'react'
import { useData } from '@/data/context'
import { dateParts, fmtTime, todayStr } from '@/lib/format'
import { isFinal, isLive, type Game } from '@/lib/types'
import { RoundButton } from './Panel'
import { TeamBadge } from './TeamBadge'
import styles from './Calendar.module.css'

const MONTH = ['Januari', 'Februari', 'Mars', 'April', 'Maj', 'Juni', 'Juli', 'Augusti', 'September', 'Oktober', 'November', 'December']
const WEEK = ['mån', 'tis', 'ons', 'tor', 'fre', 'lör', 'sön']
const pad = (n: number) => String(n).padStart(2, '0')
const useByDay = () => {
  const { games } = useData()
  return useMemo(() => {
    const m = new Map<string, Game[]>()
    for (const g of games) { const d = g.start.slice(0, 10); m.set(d, [...(m.get(d) || []), g]) }
    return m
  }, [games])
}

// The season month by month. A day the given team plays shows the opponent and the time or score, and opens that game. Any other
// game day says how many games there are and opens the day in Matcher. The chosen day is solid.
export function Calendar({ team, day }: { team?: string | null; day?: string }) {
  const { tName } = useData()
  const byDay = useByDay()
  const months = useMemo(() => [...new Set([...byDay.keys()].map((d) => d.slice(0, 7)))].sort(), [byDay])
  const today = todayStr()
  // Opens on the chosen day's month, else this month, else the nearest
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
        {WEEK.map((w) => <span key={w} className={styles.wd} aria-hidden="true">{w}</span>)}
        {Array.from({ length: days }, (_, k) => {
          const d = `${month}-${pad(k + 1)}`, list = byDay.get(d) || [], g = team ? list.find((x) => x.home === team || x.away === team) : undefined
          const home = g?.home === team, opp = g && (home ? g.away : g.home), done = !!g && (isFinal(g) || isLive(g))
          const us = home ? g?.hs : g?.as, them = home ? g?.as : g?.hs
          const cls = [styles.day, list.length ? styles.has : '', g ? (done ? styles.played : styles.next) : '', done && us! < them! ? styles.lost : '', d === today ? styles.today : '', d === day ? styles.on : ''].join(' ')
          const count = `${list.length} ${list.length === 1 ? 'match' : 'matcher'}`
          const inner = <>
            <span className={`${styles.n} num`}>{k + 1}</span>
            {g ? <><TeamBadge code={opp!} /><b className="num">{done ? `${us ?? 0}–${them ?? 0}` : fmtTime(g.start)}</b></> : list.length > 0 && <small>{count}</small>}
          </>
          const title = g ? `${tName(g.home)} – ${tName(g.away)}` : count
          const props = { className: cls, style: k === 0 ? { gridColumnStart: blanks + 1 } : undefined }
          if (!list.length) return <span key={d} {...props}>{inner}</span>
          const link = { ...props, title, 'aria-label': `${k + 1} ${t(MONTH[m - 1].toLowerCase())}, ${title}` }
          if (g) return <a key={d} {...link} href={`/match/${g.id}`}>{inner}</a>
          return <a key={d} {...link} href={`/matcher/${d}`} aria-current={d === day ? 'date' : undefined}>{inner}</a>
        })}
      </div>
    </div>
  )
}
