import { useEffect, useMemo, useState, type CSSProperties, type ReactNode } from 'react'
import { useData } from '@/data/context'
import { POS_SHORT } from '@/lib/format'
import { clubFill } from '@/lib/teams'
import { CountUp } from './CountUp'
import { Seg } from './Layout'
import styles from './Leaders.module.css'
import { Empty } from './Panel'
import { OutlineLogo } from './Pieces'
import { Bust } from './Portrait'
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
  facts?: (p: never) => [string, string | number][] // the chosen player's other numbers, on the card
  rowsFor?: (stat: LeaderStat) => LeaderRow[] // some stats only rank part of the rows (Nexus)
}

// A leader section: tabs for each stat, the chosen player as a tall card and the top 10 as one column beside it.
// Hovering (or tapping) a row in the top 10 shows that player in the big card.
export function LeaderSection({ sec, hidden = false }: { sec: LeaderSectionDef; hidden?: boolean }) {
  const { headshots, fav } = useData()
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
            <LeaderCard p={sel} value={shown[on] ?? shown[0]} label={stat.label} facts={sec.facts?.(sel as never)} seen={!hidden} />
            <ol className={styles.list}>
              <SlideIndicator kind="pill" active="[data-on]" groupKey={`ltop10-${sec.id}`} dep={`${on}|${statKey}|${hidden}`} />
              {top.map((p, i) => (
                <li key={p.id} className={i === on ? styles.on : p.team === fav ? 'fav' : undefined} data-on={i === on || undefined}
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

// The skater with the best Game Score over the last five games, in the league or in one team, on a card of their own
export function Hottest({ team, title, small }: { team?: string; title: string; small?: boolean }) {
  const { core, cur } = useData()
  const form = core.form || {}
  const p = core.seasons[cur].skaters.filter((x) => form[x.id] && (!team || x.team === team)).sort((a, b) => form[b.id][2] - form[a.id][2])[0]
  return p ? <PlayerFeature title={title} p={p} value={`${form[p.id][0]}+${form[p.id][1]}`} label="på 5 matcher" small={small} /> : null
}

// The text sizes on a player card follow the longest word of the name and the length of the number
const fit = (last: string[], value: string) => ({ '--word': Math.max(6, ...last.flatMap((x) => x.split('-')).map((x) => x.length)), '--digits': Math.max(2, value.length) })
const Meta = ({ p }: { p: LeaderRow }) => <span className={styles.meta}><TeamBadge code={p.team} />{p.team}{p.num ? ` · #${p.num}` : ''} · {POS_SHORT[p.pos] || 'F'}</span>

// The chosen player beside a top list: large on the club's colour, standing on the line where the card's own grey begins, with the
// name, the number and the other figures under it. On phones it lies down, the player to the left.
function LeaderCard({ p, value, label, facts, seen }: { p: LeaderRow; value: string; label: string; facts?: [string, string | number][]; seen: boolean }) {
  const { teams } = useData()
  const [first, ...rest] = p.name.split(' ')
  return (
    <section className={styles.lead} style={{ ...clubFill(p.team), ...fit(rest, value) } as CSSProperties}>
      <div className={styles.stage}>
        {seen && <OutlineLogo key={p.team} code={p.team} fallback={teams[p.team]?.logo} always />}
        <Bust className={styles.stand} id={p.id} name={p.name} team={p.team} />
      </div>
      <div className={styles.who}><a className={styles.name} href={`/spelare/${encodeURIComponent(p.id)}`}><span>{first}</span>{rest.join(' ')}</a><Meta p={p} /></div>
      <span className={styles.big}><b className="num"><CountUp text={value} dur={450} /></b><small>{label}</small></span>
      {!!facts?.length && <dl className={styles.facts}>{facts.map(([k, v]) => <div key={k}><dt>{k}</dt><dd className="num">{v}</dd></div>)}</dl>}
    </section>
  )
}

// A player on a card in the club's colour: the name and one big number, and beside them the player on a disc
// (Bust), over the club's crest, which draws itself like in a page header. The text is sized by its longest word. small is a lower
// one, with the number beside the name.
export function PlayerFeature({ p, value, label, title, small = false, children }: { small?: boolean; p: LeaderRow; value: string; label: string; children?: ReactNode; title: string }) {
  const { teams } = useData()
  const [first, ...rest] = p.name.split(' ')
  return (
    <section className={`panel ${styles.feat} ${small ? styles.small : ''}`} style={{ ...clubFill(p.team), ...fit(rest, value) } as CSSProperties}>
      <div className={styles.main}>
        <OutlineLogo key={p.team} code={p.team} fallback={teams[p.team]?.logo} always />
        <h2>{title}</h2>
        <a className={styles.name} href={`/spelare/${encodeURIComponent(p.id)}`}><span>{first}</span>{rest.join(' ')}</a>
        <Meta p={p} />
        <span className={styles.big}><b className="num"><CountUp text={value} dur={450} /></b><small>{label}</small></span>
        <Bust className={styles.photo} id={p.id} name={p.name} team={p.team} />
      </div>
      {children && <div className={styles.band}>{children}</div>}
    </section>
  )
}
