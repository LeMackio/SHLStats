import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { Seg } from '@/components/site/Layout'
import { Empty, Panel, RoundButton } from '@/components/site/Panel'
import { Avatar, TeamBadge } from '@/components/site/TeamBadge'
import { useData } from '@/data/context'
import { liveClock, PERIOD_NAME, type LiveEvent } from '@/data/live'
import { normName } from '@/lib/format'
import { OFFENCE } from '@/lib/match'
import { pairColors } from '@/lib/teams'
import type { GameDetails } from '@/lib/types'
import { RINK, RinkSvg, rinkSpot } from './MatchParts'
import { Mask, Reactions, reactionTo } from './Reactions'

// Live feed: every shot, block, miss, penalty, goal and goalie change, newest first
const ICON: Record<string, ReactNode> = {
  goal: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M7 17v-3a5 5 0 0 1 10 0v3" fill="currentColor" fillOpacity=".35" /><path d="M5 17h14v3H5zM12 3v2.5M5.2 6.2l1.6 1.6M18.8 6.2l-1.6 1.6M3 11.5h2M19 11.5h2" /></svg>,
  shot: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="8" /><circle cx="12" cy="12" r="3" fill="currentColor" /></svg>,
  miss: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeDasharray="3 3"><circle cx="12" cy="12" r="8" /></svg>,
  block: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round"><path d="M12 3l7 3v5c0 4.5-3 8-7 10-4-2-7-5.5-7-10V6z" /></svg>,
  penalty: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="12" cy="13" r="8" /><path d="M12 9v4l2.5 2.5M9 2h6" /></svg>,
  gk: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round"><path d="M7 21V11a5 5 0 0 1 10 0v10M4 21h16" /></svg>,
  period: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M5 21V4M5 4h11l-2 4 2 4H5" /></svg>,
  timeout: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M8 5v14M16 5v14" /></svg>,
  so: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="8" /><path d="M12 8v8M8 12h8" /></svg>,
}
const GROUP: Record<string, string> = { goal: 'goal', shot: 'shot', miss: 'shot', block: 'shot', so: 'shot', penalty: 'pen' }
const keyOf = (e: LiveEvent) => e.id != null ? `e${e.id}` : `${e.type}|${e.p}|${e.t}|${e.started ? 1 : 0}${e.finished ? 1 : 0}`
const seenByGame = new Map<string, Set<string>>() // events already shown per game, so only new ones slide in

function feedEvents(d: GameDetails): LiveEvent[] {
  const sec = (e: LiveEvent) => e.type === 'period' ? (e.finished ? 1e5 : -1) : (([m, s]) => (m || 0) * 60 + (s || 0))(String(e.t || '0:0').split(':').map(Number))
  return [...(d.live?.events || [])].sort((a, b) => (b.p || 0) - (a.p || 0) || sec(b) - sec(a) || ((b.id as number) || 0) - ((a.id as number) || 0))
}

// An event in words: the main line (usually the player), what happened, and when
function describe(e: LiveEvent, d: GameDetails, tName: (c: string) => string): { main: ReactNode; sub: string; when: string } {
  const who = String(e.player || ''), team = e.side ? tName(d[e.side]) : ''
  const when = e.p >= 5 ? 'Straff' : `${e.p === 4 ? 'ÖT ' : ''}${String(e.t || '').replace(/^0/, '')}`
  const done = (main: ReactNode, sub = '') => (main ? { main, sub, when } : { main: sub, sub: '', when })
  switch (e.type) {
    case 'goal': {
      const tag = e.en ? 'Tom kasse' : /^PP/.test(String(e.str || '')) ? 'Powerplay' : /^(SH|BP)/.test(String(e.str || '')) ? 'Boxplay' : e.ps ? 'Straffslag' : ''
      const assists = [e.a1, e.a2].filter(Boolean).join(', ')
      const [h, a] = e.score || []
      return done(<>{e.score && <><span className="fd-sc num"><b className={e.side === 'home' ? 'on' : ''}>{h}</b> – <b className={e.side === 'away' ? 'on' : ''}>{a}</b></span> </>}{who || team}</>,
        [assists ? `Assist: ${assists}` : 'Ingen assist', tag].filter(Boolean).join(' · '))
    }
    case 'shot': return done(who, 'Skott på mål')
    case 'miss': return done(who, 'Skott utanför')
    case 'block': return done(who, 'Blockerat skott')
    case 'penalty': return done(who || 'Lagstraff', [parseInt(String(e.desc)) ? `${parseInt(String(e.desc))} min` : 'Utvisning', OFFENCE[String(e.off)] || String(e.off || '')].filter(Boolean).join(' · '))
    case 'gk': return done(who, e.in ? 'Målvakt in' : 'Målvakt ut')
    case 'timeout': return done(team, 'Timeout')
    case 'so': return done(who, `Straff · ${e.goal ? 'mål' : 'räddad'}`)
    case 'period': return done(`${PERIOD_NAME(e.p)} ${e.finished ? 'är slut' : 'har börjat'}`)
    default: return done(who, e.type)
  }
}

// One event on the timeline: the icon sits on the centre line, the home team's events to the left and the
// away team's to the right, with the time on the other side of the icon. Period starts and ends sit on the line.
// Choosing an event plays it on the rink (Stage).
function FeedRow({ e, d, isNew, on, onPick }: { e: LiveEvent; d: GameDetails; isNew: boolean; on: boolean; onPick: () => void }) {
  const { tName } = useData()
  const { main, sub, when } = describe(e, d, tName)
  if (e.type === 'period' || !e.side) return <li className={`fd fd-mid fd-${e.type} ${isNew ? 'new' : ''}`}><span className="fd-pill">{ICON[e.type]}{main}</span></li>
  const mine = reactionTo(`${d.id}|${keyOf(e)}`)
  const txt = <span className="fd-txt"><b>{main}</b>{sub && <small>{sub}</small>}</span>, time = <span className="fd-t num">{when}</span>
  const icon = <span className="fd-ic">{ICON[e.type]}{mine && <span className="fd-my"><Mask kind={mine} /></span>}</span>
  return (
    <li className={`fd fd-${e.type} fd-${e.side} ${isNew ? 'new' : ''} ${on ? 'on' : ''}`} style={{ '--fc': pairColors(d.home, d.away)[e.side === 'home' ? 0 : 1] } as React.CSSProperties}>
      {e.side === 'home' ? <>{txt}{icon}{time}</> : <>{time}{icon}{txt}</>}
      <button className="fd-hit" aria-pressed={on} aria-label={`Visa ${e.type === 'goal' ? 'målet' : 'händelsen'} ${when} ${String(e.player || '')}`} onClick={onPick} />
    </li>
  )
}

// Events not seen before slide in (but not on the first draw of a game's feed). They count as new until the
// feed next changes, so other redraws in between keep them marked.
const freshByList = new Map<string, { sig: string; fresh: Set<string> }>()
function freshKeys(gameId: string, listId: string, list: LiveEvent[]) {
  const keys = list.map(keyOf), sig = keys.join(','), id = `${gameId}|${listId}`, last = freshByList.get(id)
  if (last?.sig === sig) return last.fresh
  const seen = seenByGame.get(gameId), fresh = new Set(seen ? keys.filter((k) => !seen.has(k)) : [])
  const all = seen || new Set<string>()
  for (const k of keys) all.add(k)
  seenByGame.set(gameId, all)
  freshByList.set(id, { sig, fresh })
  return fresh
}

function FeedList({ d, list, listId, on, onPick }: { d: GameDetails; list: LiveEvent[]; listId: string; on: string | null; onPick: (key: string) => void }) {
  const { tName } = useData()
  const fresh = freshKeys(d.id, listId, list)
  if (!list.length) return <Empty>Inget har hänt ännu.</Empty>
  return (
    <>
      <div className="fd-sides"><span><TeamBadge code={d.home} />{tName(d.home)}</span><span>{tName(d.away)}<TeamBadge code={d.away} /></span></div>
      <ol className="fd-list">{list.map((e) => { const k = keyOf(e); return <FeedRow key={k} e={e} d={d} isNew={fresh.has(k)} on={on === k} onPick={() => onPick(k)} /> })}</ol>
    </>
  )
}

/* The event on the rink, played once: the puck goes from where the shot was taken into the net, into the goalie, wide of the
   goal or into a defender. Events without a place (penalties, goalie changes, periods) show their icon at the centre spot. */
function Stage({ e, d, onReact }: { e: LiveEvent; d: GameDetails; onReact: () => void }) {
  const { tName } = useData()
  const [again, setAgain] = useState(0)
  const { main, sub, when } = describe(e, d, tName), side = e.side, code = side ? d[side] : null
  const color = side ? pairColors(d.home, d.away)[side === 'home' ? 0 : 1] : 'var(--solid)'
  const goalX = side === 'home' ? RINK.W - RINK.GL : RINK.GL, dir = side === 'home' ? 1 : -1, mid = RINK.H / 2
  const so = e.type === 'so', scored = e.type === 'goal' || (so && !!e.goal)
  const from = so ? [RINK.W / 2, mid] : side && typeof e.x === 'number' && typeof e.y === 'number' ? rinkSpot(side, { x: e.x, y: e.y }) : null
  let body: ReactNode
  if (from && ['goal', 'shot', 'miss', 'block', 'so'].includes(e.type)) {
    const [x0, y0] = from, off = y0 > mid ? 1 : -1
    const [x1, y1] = scored ? [goalX + dir * 9, mid + off * 5] : e.type === 'miss' ? [goalX + dir * 30, mid + off * 34]
      : e.type === 'block' ? [x0 + (goalX - x0) * 0.45, y0 + (mid - y0) * 0.45] : [goalX - dir * 14, mid + off * 4]
    body = <>
      {scored && <g clipPath="url(#sg-ice)"><circle className="sg-flood" cx={goalX} cy={mid} r={RINK.W} /></g>}
      <line className="sg-trail" pathLength={1} x1={x0} y1={y0} x2={x1} y2={y1} />
      <circle className="sg-from" cx={x0} cy={y0} r="9" />
      {[0, 1, 2].slice(0, scored ? 3 : 1).map((i) => <circle key={i} className="sg-ring" style={{ '--n': i } as React.CSSProperties} cx={x1} cy={y1} r={scored ? 26 : 17} />)}
      <circle className="sg-puck" cx={x1} cy={y1} r="7" style={{ '--dx': `${x0 - x1}px`, '--dy': `${y0 - y1}px` } as React.CSSProperties} />
    </>
  } else body = <g className="sg-sign"><circle cx={RINK.W / 2} cy={mid} r="44" /><svg x={RINK.W / 2 - 24} y={mid - 24} width="48" height="48">{ICON[e.type]}</svg></g>
  // The player's portrait and page, when the season's lists know the name
  const p = useFeedPlayer(e, code)
  return (
    <div className="sg" style={{ '--fc': color } as React.CSSProperties}>
      <button className="sg-rink" type="button" aria-label="Spela upp igen" title="Spela upp igen" onClick={() => setAgain(again + 1)}>
        <RinkSvg d={d}>
          <clipPath id="sg-ice"><rect width={RINK.W} height={RINK.H} rx="84" /></clipPath>
          <g key={`${keyOf(e)}|${again}`} className={`sg-${scored ? 'goal' : e.type}`}>{body}</g>
        </RinkSvg>
      </button>
      <div className="sg-cap">
        {e.player && code ? <Avatar key={String(e.player)} id={p} name={String(e.player)} team={code} size="md" eager /> : code ? <TeamBadge code={code} size="md" /> : <span className="fd-ic">{ICON[e.type]}</span>}
        <span className="fd-txt"><b>{p ? <a href={`#/spelare/${encodeURIComponent(p)}`}>{main}</a> : main}</b>{sub && <small>{sub}</small>}</span>
        <span className="fd-t num">{e.type === 'period' ? '' : when}</span>
      </div>
      <Reactions key={keyOf(e)} id={`${d.id}|${keyOf(e)}`} onChange={onReact} />
    </div>
  )
}
function useFeedPlayer(e: LiveEvent, code: string | null) {
  const { core, cur } = useData()
  if (!e.player || !code) return null
  const n = normName(String(e.player)), s = core.seasons[cur]
  return [...s.skaters, ...s.goalies].find((x) => x.team === code && normName(x.name) === n)?.id ?? null
}

// The event on the rink: the one chosen in the list, otherwise always the latest. Choosing the same one again lets go of it.
function useStage(d: GameDetails) {
  const events = feedEvents(d)
  const [picked, setPicked] = useState<string | null>(null), [, redraw] = useState(0)
  const e = events.find((x) => keyOf(x) === picked) ?? events[0]
  return {
    events, on: e ? keyOf(e) : null,
    pick: (k: string) => setPicked(k === picked ? null : k),
    stage: e ? <Stage e={e} d={d} onReact={() => redraw((n) => n + 1)} /> : null,
  }
}

// The card at the top of a live game: the latest event on the rink beside the list. The round arrow opens the whole feed
export function FeedCard({ d }: { d: GameDetails }) {
  const [open, setOpen] = useState(false)
  const { events, on, pick, stage } = useStage(d)
  return (
    <Panel className="wide feed-card" title={<><i className="live-dot" />Live-flöde</>} extra={<RoundButton icon="open" label="Öppna hela live-flödet" onClick={() => setOpen(true)} />}>
      <div className="fd-live">
        {stage}
        <div className="fd-latest"><FeedList d={d} list={events.slice(0, 6)} listId="peek" on={on} onPick={pick} /></div>
      </div>
      {open && <FeedDialog d={d} onClose={() => setOpen(false)} />}
    </Panel>
  )
}

// Full-screen feed, kept up to date while it is open
function FeedDialog({ d, onClose }: { d: GameDetails; onClose: () => void }) {
  const dlg = useRef<HTMLDialogElement>(null), body = useRef<HTMLDivElement>(null)
  const [filter, setFilter] = useState<'all' | 'goal' | 'shot' | 'pen'>('all')
  // Everything already in the feed counts as seen, so only events arriving while it is open slide in
  useState(() => { const s = seenByGame.get(d.id) || new Set<string>(); for (const e of d.live?.events || []) s.add(keyOf(e)); seenByGame.set(d.id, s) })
  useEffect(() => { dlg.current?.showModal() }, [])
  // Every way of closing tells the card directly (a dialog's close event can't be relied on to arrive)
  const close = () => { dlg.current?.close(); onClose() }
  // Live updates redraw the list without moving the scroll position
  const top = useRef(0)
  useLayoutEffect(() => { if (body.current) body.current.scrollTop = top.current })
  const { events: ev, on, pick, stage } = useStage(d)
  const cnt = (types: string[], side: string) => ev.filter((e) => types.includes(e.type) && e.side === side).length
  const stat = (label: string, types: string[]) => <div><b className="num">{cnt(types, 'home')}–{cnt(types, 'away')}</b><span>{label}</span></div>
  const shown = ev.filter((e) => filter === 'all' || GROUP[e.type] === filter)
  return (
    <dialog className="feed-dlg" id="feed" ref={dlg} onClose={onClose} onCancel={(e) => { e.preventDefault(); close() }} onClick={(e) => { if (e.target === dlg.current) close() }}>
      <div className="fd-head">
        <button className="fd-close" aria-label="Stäng" onClick={close}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round"><path d="M6 6l12 12M18 6L6 18" /></svg></button>
        <div className="fd-match">
          <span className="fd-tm"><TeamBadge code={d.home} size="lg" /><small>{d.home}</small></span>
          <span className="fd-scorebox"><b className="num">{d.hs}–{d.as}</b><span className="fd-clock"><i className="live-dot" />{liveClock(d.live ?? null)}</span></span>
          <span className="fd-tm"><TeamBadge code={d.away} size="lg" /><small>{d.away}</small></span>
        </div>
      </div>
      {stage}
      <div className="fd-stats">{stat('Skott på mål', ['shot', 'goal'])}{stat('Utanför', ['miss'])}{stat('Blockerade', ['block'])}{stat('Utvisningar', ['penalty'])}</div>
      <Seg className="fd-filter" id="fd-filter" value={filter} onChange={setFilter} options={[['all', 'Allt'], ['goal', 'Mål'], ['shot', 'Skott'], ['pen', 'Utvisningar']]} />
      <div className="fd-body" ref={body} onScroll={(e) => { top.current = e.currentTarget.scrollTop }}><FeedList d={d} list={shown} listId={`dlg-${filter}`} on={on} onPick={pick} /></div>
    </dialog>
  )
}
