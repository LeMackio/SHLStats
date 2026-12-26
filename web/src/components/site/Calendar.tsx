import { t } from '@/i18n'
import { useMemo, useState } from 'react'
import { useData } from '@/data/context'
import { dateParts, fmtDay, fmtTime, todayStr } from '@/lib/format'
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
// game day says how many games there are and opens the day in Matcher, or, with onDay, is handed over to the caller (which
// also hears about a team day when it is pointed at). The chosen day is solid.
export function Calendar({ team, day, onDay }: { team?: string | null; day?: string; onDay?: (d: string) => void }) {
  const { tName } = useData()
  const byDay = useByDay()
  const months = useMemo(() => [...new Set([...byDay.keys()].map((d) => d.slice(0, 7)))].sort(), [byDay])
  const today = todayStr()
  // Opens on the chosen day's month (a day picked in the calendar itself doesn't move it), else this month, else the nearest
  const [opened] = useState(day)
  const first = ((onDay ? opened : day) || today).slice(0, 7)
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
          if (g) return <a key={d} {...link} href={`#/match/${g.id}`} onPointerEnter={(e) => { if (e.pointerType === 'mouse') onDay?.(d) }} onFocus={() => onDay?.(d)}>{inner}</a>
          return onDay
            ? <button key={d} {...link} type="button" aria-pressed={d === day} onClick={() => onDay(d)}>{inner}</button>
            : <a key={d} {...link} href={`#/matcher/${d}`} aria-current={d === day ? 'date' : undefined}>{inner}</a>
        })}
      </div>
    </div>
  )
}

// The calendar with the chosen day's games beside it, each a link to its page. Opens on today, or the next game day.
export function CalendarDay({ team }: { team?: string | null }) {
  const { tName } = useData()
  const byDay = useByDay(), today = todayStr()
  const days = useMemo(() => [...byDay.keys()].sort(), [byDay])
  const [picked, setDay] = useState<string | null>(null)
  const day = picked ?? days.find((d) => d >= today) ?? days[days.length - 1]
  const list = [...(byDay.get(day) || [])].sort((a, b) => a.start.localeCompare(b.start))
  return (
    <div className={styles.wrap}><div className={styles.split}>
      <Calendar team={team} day={day} onDay={setDay} />
      <div className={styles.games}>
        <h3>{day === today ? 'Idag' : fmtDay(day)}</h3>
        {list.map((g) => {
          const on = isFinal(g) || isLive(g), side = (c: string) => <span className={styles.side}><TeamBadge code={c} size="md" /><b title={tName(c)}>{c}</b></span>
          return (
            <a key={g.id} className={`${styles.game} ${team && (g.home === team || g.away === team) ? styles.mine : ''}`} href={`#/match/${g.id}`} aria-label={`${tName(g.home)} – ${tName(g.away)}`}>
              {side(g.home)}<span className={`${styles.mid} num`}>{on ? `${g.hs ?? 0}–${g.as ?? 0}` : fmtTime(g.start)}{isLive(g) && <i className="live-dot" />}</span>{side(g.away)}
            </a>
          )
        })}
      </div>
    </div></div>
  )
}
