import { useEffect, useMemo, useState, type CSSProperties } from 'react'
import { useData } from '@/data/context'
import { POS_SHORT } from '@/lib/format'
import { teamHue, vivid } from '@/lib/teams'
import { CountUp } from './CountUp'
import { Seg } from './Layout'
import styles from './Leaders.module.css'
import { Empty } from './Panel'
import { OutlineLogo } from './Pieces'
import { Portrait } from './Portrait'
import { SlideIndicator } from './SlideIndicator'
import { PlayerLink, TeamBadge } from './TeamBadge'

export type LeaderRow = { id: string; name: string; team: string; pos: string; num?: number | null }
export interface LeaderStat { k: string; label: string; v: (p: never) => number; tie?: (p: never) => number; asc?: boolean; f?: (x: number) => string }
export interface LeaderSectionDef {
  id: string
  title: string
  note?: string
  rows: LeaderRow[]
  stats: LeaderStat[]
  rowsFor?: (stat: LeaderStat) => LeaderRow[] // some stats only rank part of the rows (Nexus)
}

// A leader section: tabs for each stat, the leader with a full headshot, and the top 10 below.
// Hovering (or tapping) a row in the top 10 shows that player in the big card.
export function LeaderSection({ sec, hidden = false }: { sec: LeaderSectionDef; hidden?: boolean }) {
  const { headshots } = useData()
  const [statKey, setStatKey] = useState(sec.stats[0].k)
  const [on, setOn] = useState(0)
  const stat = sec.stats.find((s) => s.k === statKey)!
  const fmt = stat.f || ((x: number) => String(x))

  const top = useMemo(() => [...(sec.rowsFor ? sec.rowsFor(stat) : sec.rows)].sort((a, b) =>
    (stat.asc ? stat.v(a as never) - stat.v(b as never) : stat.v(b as never) - stat.v(a as never)) || (stat.tie ? stat.tie(b as never) - stat.tie(a as never) : 0),
  ).slice(0, 10), [sec, stat])
  const shown = top.map((p) => fmt(stat.v(p as never)))
  // Players with the same value share a rank, shown as T7
  const rankOf = (i: number) => shown.indexOf(shown[i]) + 1
  const tied = (i: number) => shown.filter((x) => x === shown[i]).length > 1

  // Load the other headshots in advance so switching player is instant
  useEffect(() => { for (const p of top.slice(1)) if (headshots[p.id]) new Image().src = headshots[p.id][1] }, [top, headshots])

  const sel = top[on] || top[0]
  return (
    <section className="panel lsec" data-sec={sec.id} hidden={hidden}>
      <div className="p-head"><h2>{sec.title}</h2>{sec.note && <span className="stamp">{sec.note}</span>}</div>
      <Seg className="lsec-tabs" id={`lt-${sec.id}`} label={`${sec.title}: statistik`} value={statKey} onChange={(k) => { setStatKey(k); setOn(0) }} options={sec.stats.map((s) => [s.k, s.label])} />
      <div className="p-body" id={`lb-${sec.id}`}>
        {!top.length ? <Empty>Ingen statistik ännu.</Empty> : (
          <div className={styles.wrap}>
            <Feature p={sel} value={shown[on] ?? shown[0]} seen={!hidden} />
            <ol className={styles.list} style={{ '--rows': Math.ceil(top.length / 2) } as CSSProperties}>
              <SlideIndicator kind="pill" active="[data-on]" groupKey={`ltop10-${sec.id}`} dep={`${on}|${statKey}|${hidden}`} />
              {top.map((p, i) => (
                <li key={p.id} className={i === on ? styles.on : undefined} data-on={i === on || undefined}
                  onMouseOver={() => setOn(i)} onFocus={() => setOn(i)}
                  onClick={(e) => { if (!(e.target as Element).closest('a')) setOn(i) }}>
                  <span className={`${styles.r} num`}>{tied(i) ? 'T' : ''}{rankOf(i)}</span>
                  <TeamBadge code={p.team} /><PlayerLink id={p.id} name={p.name} /><b className="num">{shown[i]}</b>
                </li>
              ))}
            </ol>
          </div>
        )}
      </div>
    </section>
  )
}

// The chosen player: who, the number, and the photo standing on the banner's edge, over the club's crest, which draws itself like
// in a page header (again when the club changes or a hidden section is shown)
function Feature({ p, value, seen }: { p: LeaderRow; value: string; seen: boolean }) {
  const { teams } = useData()
  return (
    <div className={styles.feat} style={{ '--tc': vivid(teamHue(p.team)) } as CSSProperties}>
      {seen && <OutlineLogo key={p.team} code={p.team} fallback={teams[p.team]?.logo} plan always />}
      <div className={styles.info}>
        <div className={styles.who}>
          <a className={styles.name} href={`#/spelare/${encodeURIComponent(p.id)}`}>{p.name}</a>
          <span className={styles.meta}><TeamBadge code={p.team} />{p.team} · #{p.num ?? '–'} · {POS_SHORT[p.pos] || 'F'}</span>
        </div>
        <span className={`${styles.value} num`}><CountUp text={value} dur={450} /></span>
      </div>
      <div className={styles.photo}><Portrait id={p.id} name={p.name} team={p.team} size="feat" /></div>
    </div>
  )
}
