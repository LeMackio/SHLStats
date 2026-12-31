import { pick } from '@/i18n'
import { useState, type CSSProperties, type ReactNode } from 'react'
import { Col, Cols, Seg } from '@/components/site/Layout'
import { Empty, Panel } from '@/components/site/Panel'
import { PlayerLink, Surface, TeamBadge } from '@/components/site/TeamBadge'
import { TeamToggle } from '@/components/site/TeamToggle'
import { useData } from '@/data/context'
import type { LiveEvent } from '@/data/live'
import { normName } from '@/lib/format'
import { safeEmbed } from '@/lib/game'
import { OFFENCE } from '@/lib/match'
import { useTeamSide } from '@/lib/pageState'
import { shortName, strengthTag } from '@/lib/stats'
import { pairFills } from '@/lib/teams'
import type { GameDetails, GoalEvent, PenaltyEvent } from '@/lib/types'
import { useNarrow } from '@/lib/useNarrow'
import styles from './Events.module.css'
import { Rink } from './MatchParts'

type Side = 'home' | 'away'
type Item = { p: number; t: string; side: Side; goal?: GoalEvent; pen?: PenaltyEvent; ev?: LiveEvent }
const SHOTS = ['shot', 'miss', 'block']
const PERIOD = (p: number) => (p === 4 ? 'Övertid' : p >= 5 ? 'Straffar' : `Period ${p}`)

// Goals, penalties and everything else in one list, in the order it happened
function items(d: GameDetails): Item[] {
  const all: Item[] = [
    ...d.goals.filter((g) => g.p < 5).map((goal) => ({ p: goal.p, t: goal.t, side: goal.team, goal })),
    ...d.pens.map((pen) => ({ p: pen.p, t: pen.t, side: pen.team, pen })),
    // Goalies leave the ice at the end of every game, and most of the changes are for an extra attacker: only who starts, and who comes in later
    ...(d.ev || []).filter((e) => e.side && !(e.type === 'gk' && !e.in)).map((ev) => ({ p: ev.p, t: String(ev.t || '00:00'), side: ev.side!, ev })),
  ]
  const inNet: Partial<Record<Side, unknown>> = {}
  return all.sort((a, b) => a.p - b.p || (a.p < 5 ? a.t.localeCompare(b.t) : Number(a.ev?.n ?? a.ev?.id ?? 0) - Number(b.ev?.n ?? b.ev?.id ?? 0)))
    .filter((x) => { if (x.ev?.type !== 'gk') return true; const back = inNet[x.side] === x.ev.player; inNet[x.side] = x.ev.player; return !back })
}

function useIds(d: GameDetails) {
  const by = { home: new Map<string, string | null>(), away: new Map<string, string | null>() }
  for (const s of ['home', 'away'] as const) for (const r of [...(d.box[s] || []), ...(d.gk[s] || [])]) by[s].set(normName(r.name), r.id)
  return (name: unknown, s: Side) => <PlayerLink id={by[s].get(normName(String(name))) ?? undefined} name={String(name)} />
}

function Row({ x, d, who }: { x: Item; d: GameDetails; who: ReturnType<typeof useIds> }) {
  const { tName } = useData()
  const { goal, pen, ev } = x
  let main: ReactNode, sub: ReactNode, right: ReactNode = null
  if (goal) {
    const st = strengthTag(goal), helpers = [goal.a1, goal.a2].filter(Boolean), clip = goal.clip && safeEmbed(goal.clip.embed) ? goal.clip : null
    main = <PlayerLink id={goal.scorer?.id} name={goal.scorer?.name || 'Okänd'} />
    sub = <>{st && <b>{st} </b>}{helpers.length ? <>Assist: {helpers.map((a) => shortName(a!.name)).join(', ')}</> : 'Ingen assist'}</>
    right = <>{clip && <button className={styles.play} data-embed={clip.embed} data-title={`${goal.scorer?.name || 'Mål'} ${goal.score[0]}–${goal.score[1]}`} aria-label="Spela upp målet"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l10.5-6.5z" fill="currentColor" /></svg></button>}<b className="num">{goal.score[0]}–{goal.score[1]}</b></>
  } else if (pen) {
    main = pen.player ? <PlayerLink id={pen.player.id} name={pen.player.name} /> : 'Lagstraff'
    sub = OFFENCE[pen.off || ''] || pen.off
    right = pen.desc.replace(/\(?Team Penalty\)?/, '').replace(/\bGM\b|Game Misconduct/, 'Game misconduct').trim()
  } else if (ev) {
    const name = ev.player ? who(ev.player, x.side) : tName(d[x.side])
    main = name
    if (ev.type === 'so') { sub = ev.goal ? pick('Mål', 'Goal') : 'Miss'; const s = ev.score; right = s && <b className="num">{s[0]}–{s[1]}</b> }
    else sub = ({ gk: x.p === 1 && x.t === '00:00' ? 'Startar i mål' : 'Går in i mål', timeout: 'Timeout', shot: 'Skott på mål', miss: 'Skott utanför', block: 'Täckt skott' } as Record<string, string>)[ev.type]
  }
  const fill = pairFills(d.home, d.away)[x.side === 'home' ? 0 : 1]
  const shot = ev && SHOTS.includes(ev.type)
  return (
    <li className={`${styles.row} ${goal || ev?.goal ? styles.goal : ''} ${shot ? styles.shot : ''}`} style={{ '--c': `var(--${x.side === 'home' ? 'hb' : 'ab'})` } as CSSProperties}>
      <span className={`${styles.t} num`}>{x.p >= 5 ? `${ev?.n ?? ''}` : x.t}</span>
      <Surface.Provider value={goal || ev?.goal ? fill : null}><TeamBadge code={d[x.side]} /></Surface.Provider>
      <span className={styles.who}><span>{main}</span><small>{sub}</small></span>
      <span className={styles.right}>{right}</span>
    </li>
  )
}

type Filter = 'all' | 'goals' | 'shots'
function EventList({ d }: { d: GameDetails }) {
  const [filter, setFilter] = useState<Filter>('all'), [per, setPer] = useState('0')
  const who = useIds(d)
  const all = items(d), periods = [...new Set([...d.periods.map((p) => Math.min(p.p, 5)), ...all.map((x) => x.p)])].filter((p) => p > 0).sort()
  const shown = all.filter((x) => filter === 'goals' ? x.goal || x.ev?.goal : filter === 'shots' || !(x.ev && SHOTS.includes(x.ev.type)))
  // While the game is on, the latest comes first
  const order = d.live ? <T,>(a: T[]) => [...a].reverse() : <T,>(a: T[]) => a
  return (
    <Panel title="Händelser">
      <div className={styles.list}>
        <div className={styles.filters}>
          <Seg id="ev-what" label="Visa" fill value={filter} onChange={setFilter} options={[['all', 'Allt'], ['goals', 'Bara mål'], ['shots', 'Med skott']]} />
          <Seg id="ev-period" label="Period" fill value={per} onChange={setPer} options={[['0', 'Alla'], ...periods.map((p) => [String(p), p === 4 ? 'ÖT' : p >= 5 ? 'STR' : `P${p}`] as [string, string])]} />
        </div>
        {order(periods).filter((p) => per === '0' || String(p) === per).map((p) => {
          const rows = order(shown.filter((x) => x.p === p)), sum = d.periods.find((x) => Math.min(x.p, 5) === p)
          if (!rows.length && per === '0' && (p > 3 || filter === 'goals')) return null
          const goals = (s: Side) => d.goals.filter((g) => g.p === p && g.team === s).length
          return (
            <section key={p} className={styles.period}>
              <h3>{PERIOD(p)}<span className="num">{p >= 5 && sum ? `${sum.h}–${sum.a}` : p < 5 ? `${goals('home')}–${goals('away')}` : ''}</span></h3>
              {rows.length ? <ol>{rows.map((x, i) => <Row key={i} x={x} d={d} who={who} />)}</ol> : <p className={styles.none}>{filter === 'goals' ? 'Inga mål.' : d.live ? 'Inget har hänt ännu.' : 'Inga händelser.'}</p>}
            </section>
          )
        })}
      </div>
    </Panel>
  )
}

// Every player with an attempt: goals, on goal, wide and blocked
type Shooter = { name: string; g: number; on: number; miss: number; block: number }
const total = (r: Shooter) => r.on + r.miss + r.block
function shootersOf(d: GameDetails, side: Side): Shooter[] {
  const by = new Map<string, Shooter>()
  const of = (name: unknown) => { const k = normName(String(name)); if (!by.has(k)) by.set(k, { name: String(name), g: 0, on: 0, miss: 0, block: 0 }); return by.get(k)! }
  for (const g of d.goals) if (g.p < 5 && g.team === side && g.scorer) { const r = of(g.scorer.name); r.g++; r.on++ }
  for (const e of d.ev || []) if (e.side === side && e.player && e.p < 5) { if (e.type === 'shot') of(e.player).on++; else if (e.type === 'miss') of(e.player).miss++; else if (e.type === 'block') of(e.player).block++ }
  return [...by.values()].sort((a, b) => total(b) - total(a) || b.on - a.on)
}
// fill: at least so many rows, so two tables beside each other keep their rows on the same lines
function ShooterTable({ d, side, rows, fill = 0 }: { d: GameDetails; side: Side; rows: Shooter[]; fill?: number }) {
  const who = useIds(d)
  if (!rows.length) return <Empty>Inga skott ännu.</Empty>
  return (
    <table className="t tight">
      <thead><tr><th className="l"><TeamBadge code={d[side]} /></th><th title="Mål">Mål</th><th title="Skott på mål, målen inräknade">På mål</th><th className={styles.extra} title="Skott utanför">Utanför</th><th className={styles.extra} title="Skott som täcktes på vägen">Täckta</th><th title="Alla skottförsök">Totalt</th></tr></thead>
      <tbody>
        {rows.map((r) => <tr key={r.name}><td className="l">{who(r.name, side)}</td><td>{r.g || <span className="faint">0</span>}</td><td>{r.on}</td><td className={styles.extra}>{r.miss}</td><td className={styles.extra}>{r.block}</td><td className="hl">{total(r)}</td></tr>)}
        {Array.from({ length: Math.max(0, fill - rows.length) }, (_, i) => <tr key={i} className={styles.blank} aria-hidden="true"><td colSpan={6} /></tr>)}
      </tbody>
    </table>
  )
}

// Händelser: what happened, minute by minute, and beside it who took the shots, both teams in one card. The shot map is on Översikt,
// except on phones, where it only fits here.
export function MatchEvents({ d }: { d: GameDetails }) {
  const narrow = useNarrow(), [side, setSide] = useTeamSide()
  const [hb, ab] = pairFills(d.home, d.away)
  const home = shootersOf(d, 'home'), away = shootersOf(d, 'away'), most = Math.max(home.length, away.length)
  const map = narrow && [...d.shots, ...d.goals].some((s) => s.x != null) && <Panel title="Skottkarta"><div className="chart mid"><Rink d={d} /></div></Panel>
  const shooters = !!d.ev?.length && <Panel title="Skott per spelare" className="grow-card">{narrow
    ? <TeamToggle home={d.home} away={d.away} side={side} setSide={setSide} panes={{ home: <ShooterTable d={d} side="home" rows={home} />, away: <ShooterTable d={d} side="away" rows={away} /> }} />
    : <div className={styles.shooters} style={{ '--rows': most + 1 } as CSSProperties}>{([['home', home], ['away', away]] as const).map(([s, rows]) => <div key={s}><ShooterTable d={d} side={s} rows={rows} fill={most} /></div>)}</div>}</Panel>
  return (
    <div className={styles.page} style={{ '--hb': hb, '--ab': ab } as CSSProperties}>
      {narrow ? <Cols><Col><EventList d={d} />{map}{shooters}</Col></Cols>
        : shooters ? <Cols w="minmax(0, 1fr) minmax(0, 1.7fr)"><Col><EventList d={d} /></Col><Col>{shooters}</Col></Cols>
          : <EventList d={d} />}
    </div>
  )
}
