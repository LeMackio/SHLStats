import { useEffect, useRef, useState, type ReactNode } from 'react'
import { FeedCard, keyOf } from '@/components/match/Feed'
import { Cmp, CmpRow, GoalieRows, GoalList, MatchEvents, MatchGoalies, MatchPlayers, MatchVideo, Periods, Report, Rink, Stars, TeamCompare } from '@/components/match/MatchParts'
import { Board, Col, Cols, RouteTabs, type TabDef } from '@/components/site/Layout'
import { locale } from '@/i18n'
import { Momentum, WinChart } from '@/components/match/LiveCharts'
import { Form } from '@/components/site/Form'
import { Hottest } from '@/components/site/Leaders'
import { Empty, PageState, Panel, Skeleton } from '@/components/site/Panel'
import { ClipCard, LineupGrid, OutlineLogo } from '@/components/site/Pieces'
import { RollNumber } from '@/components/site/RollNumber'
import { Stakes } from '@/components/match/Stakes'
import { useSeam } from '@/components/match/useSeam'
import { Tv } from '@/components/site/Tv'
import { Avatar, PlayerLink, TeamBadge, TeamLink } from '@/components/site/TeamBadge'
import { TeamToggle } from '@/components/site/TeamToggle'
import { useTeamSide } from '@/lib/pageState'
import { useData } from '@/data/context'
import { hasGame, liveDetails, loadGame, peekGame, type Lineups } from '@/data/games'
import { useOfficialLineup } from '@/data/lineups'
import { LIVE_API, liveClock, loadBox, loadLive, pollLive, type LiveBox, type LiveData, type LiveEvent } from '@/data/live'
import { dateParts, dec, fmtDate, fmtDay, fmtTime, oddsTxt, pctTxt, sum } from '@/lib/format'
import { safeEmbed, statusTxt } from '@/lib/game'
import { stakesOf } from '@/lib/stakes'
import { useNarrow } from '@/lib/useNarrow'
import { expectedGoals } from '@/lib/match'
import { usePageTitle } from '@/lib/pageTitle'
import { gsaa, shortName, zoneBad } from '@/lib/stats'
import { pairColors, teamHue, vivid } from '@/lib/teams'
import { isFinal, isLive, type Game, type GameDetails } from '@/lib/types'
import { NotFound } from './NotFound'

export function MatchPage({ id, tab }: { id: string; tab: string }) {
  const { gamesById } = useData()
  const g = gamesById[id]
  usePageTitle(g ? `${g.home}–${g.away}` : null)
  if (!g) return <NotFound msg="Matchen hittades inte." />
  return <Match g={g} want={tab} />
}

// A played game's data, and while it is being played the relay's live data on top (refreshed every 6 seconds). When it ends,
// the relay's data stays until the site's own data has the game.
function useMatchData(g: Game, lineups: Lineups) {
  const { core, cur } = useData()
  const done = isFinal(g), live = isLive(g)
  const [base, setBase] = useState<{ ready: boolean; d: GameDetails | null }>({ ready: !(done || live) || hasGame(g.id), d: peekGame(g.id) })
  // tried: the relay has answered (or failed) at least once, so the first draw already shows the live state
  const [live$, setLive] = useState<{ tried: boolean; L: LiveData | null; box: LiveBox | null }>({ tried: false, L: null, box: null })
  useEffect(() => {
    if (!done && !live) return
    let off = false
    loadGame(g.id).then((d) => { if (!off) setBase({ ready: true, d }) })
    return () => { off = true }
  }, [g.id, done, live])
  const follow = !!LIVE_API && (live || (done && base.ready && !base.d))
  useEffect(() => {
    if (!follow) return
    let off = false
    const tick = () => Promise.all([loadLive(g.id, 0), loadBox(g.id)]).then(([x, box]) => { if (!off) setLive((p) => ({ tried: true, L: x ? { ...x } : p.L, box })) })
    const stop = pollLive(tick, live ? 6000 : 60000)
    return () => { off = true; stop() }
  }, [g.id, live, follow])
  const L = live$.L
  const d = follow && L && (live || L.events.length) ? liveDetails(g, L, base.d, core.seasons[cur], live$.box, lineups) : base.d
  return { ready: base.ready && (!follow || live$.tried), d }
}

// What happens while the page is open shows in the header: a shot makes the club's colour surge, a goal floods it, and the
// scorer or the penalised player takes the clock's place for a while
type Moment = { e: LiveEvent; key: string }
function useMoments(id: string, L: LiveData | null | undefined, push: ReturnType<typeof useSeam>[1]) {
  const [now, setNow] = useState<Moment | null>(null)
  const seen = useRef<{ id: string; keys: Set<string> } | null>(null)
  useEffect(() => {
    if (!L) return
    const before = seen.current, keys = new Set(L.events.map(keyOf))
    seen.current = { id, keys }
    if (before?.id !== id) return
    const fresh = L.events.filter((e) => e.side && !before.keys.has(keyOf(e)))
    const e = ['goal', 'penalty', 'shot'].map((t) => fresh.findLast((x) => x.type === t)).find(Boolean)
    if (!e) return
    if (e.type !== 'penalty') push(e.side!, e.type === 'goal' ? 'goal' : 'shot')
    if (e.type !== 'shot') setNow({ e, key: keyOf(e) })
  }, [id, L, push])
  useEffect(() => {
    if (!now) return
    const t = setTimeout(() => setNow(null), 5000)
    return () => clearTimeout(t)
  }, [now])
  return now
}

function Match({ g, want }: { g: Game; want: string }) {
  const { core, cur, tName } = useData()
  const done = isFinal(g), live = isLive(g)
  const official = useOfficialLineup(g, core.seasons[cur], live || (!done && want === 'uppstallning'))
  const { ready, d } = useMatchData(g, official)

  const [band, push] = useSeam(ready)
  const moment = useMoments(g.id, d?.live, push)

  if (!ready) return <Skeleton kind="match" />
  // During a game the score comes from the live data
  const hs = live && d ? d.hs : g.hs, as = live && d ? d.as : g.as
  const base = `/match/${g.id}`
  // Played and live games: phones show the line-ups at the bottom of Spelarstatistik; video is always last
  const tabs: TabDef[] = done || live
    ? [{ key: '', label: 'Översikt' }, { key: 'spelare', label: 'Spelarstatistik' }, { key: 'skott', label: 'Händelser' },
      { key: 'video', label: 'Video', count: d ? d.goals.filter((x) => x.clip).length + (d.hl ? 1 : 0) || '' : '' }]
    : [{ key: '', label: 'Preview' }, { key: 'uppstallning', label: 'Uppställningar' }]
  const tab = tabs.some((t) => t.key === want) ? want : ''
  // A coming game shows its day and time in the header already, so the line below only has the arena
  const meta = [done || live ? `${fmtDay(g.start)} ${dateParts(g.start).y}, ${fmtTime(g.start)}` : '', d?.arena || g.arena, d?.att ? `Publik ${d.att.toLocaleString(locale())}` : ''].filter(Boolean) as string[]
  const [hc, ac] = pairColors(g.home, g.away)
  const rec = (c: string) => {
    const i = core.standings.findIndex((t) => t.code === c)
    return i >= 0 ? <span className="mh-rec"><span className="gc-rank" style={{ '--zone': zoneBad(i + 1) } as React.CSSProperties}>{i + 1}</span>{core.standings[i].pts} p</span> : null
  }
  // Home on the left, away on the right (the usual order, so no label)
  const team = (c: string) => (
    <a className="mteam" href={`/lag/${c}`}><TeamBadge code={c} size="xl" /><b>{tName(c)}</b>{rec(c)}</a>
  )

  let body: ReactNode
  if (done || live) {
    if (!d) body = <PageState icon="later" title="Ingen matchdata ännu" description="Detaljerad matchdata hämtas vid nästa uppdatering." />
    else body = tab === 'video' ? <MatchVideo d={d} /> : tab === 'spelare' ? <MatchPlayers d={d} official={official} /> : tab === 'skott' ? <MatchEvents d={d} /> : <Summary d={d} done={done} />
  } else body = tab === 'uppstallning' ? <LineupTab g={g} official={official} /> : <Preview g={g} />

  return (
    <>
      <section className="panel mpanel" style={{ '--hc': hc, '--ac': ac, '--hb': vivid(teamHue(g.home)), '--ab': vivid(teamHue(g.away)) } as React.CSSProperties}>
        <div className="band" ref={band}>
          {/* The home club's colour and logo outline on the left, the away club's on the right, with a liquid seam between them */}
          <div className="mbg" aria-hidden="true">
            <div className="mbg-side mbg-home"><OutlineLogo code={g.home} /></div>
            <div className="mbg-side mbg-away"><OutlineLogo code={g.away} /></div>
          </div>
          <div className="mhead" style={{ '--n': Math.max(tName(g.home).length, tName(g.away).length) } as React.CSSProperties}>
            {team(g.home)}
            <div className="mscore">
              {done || live ? <div className="sc"><RollNumber id={`${g.id}h`} value={hs ?? 0} />–<RollNumber id={`${g.id}a`} value={as ?? 0} /></div> : <div className="sc sm">{fmtTime(g.start)}</div>}
              <div className={`st ${moment ? `moment m-${moment.e.type}` : live ? 'live' : ''}`} aria-live={live ? 'polite' : undefined} key={moment?.key ?? 'status'}>
                {moment ? <>{moment.e.type === 'goal' ? 'Mål!' : `${parseInt(String(moment.e.desc)) || 2} min`} <b>{shortName(String(moment.e.player || '')) || moment.e.side && d![moment.e.side]}</b></> : done ? statusTxt(g) : live ? <><i className="live-dot" />{liveClock(d?.live ?? null)}</> : fmtDay(g.start)}
              </div>
            </div>
            {team(g.away)}
          </div>
        </div>
        <div className="mmeta" style={{ paddingTop: 14 }}>{meta.map((m) => <span key={m}>{m}</span>)}<Tv g={g} link /></div>
        <RouteTabs base={base} tabs={tabs} active={tab} />
      </section>
      {body}
    </>
  )
}

// A game that is on or over. Three columns: what happened, the numbers, and the video with the best players (or, while it is on,
// the win chance), then the shots minute by minute beside where they came from. Phones keep to the main cards; the rest is in the tabs.
function Summary({ d, done }: { d: GameDetails; done: boolean }) {
  const { core } = useData()
  const narrow = useNarrow()
  const live = !!d.live, chart = !!d.shots?.length || live
  // During a game the goals card appears with the first goal (the clock is in the header above)
  const goals = !(live && !d.goals.length) && <Panel title="Mål"><GoalList d={d} /></Panel>
  const stats = <Panel title="Lagstatistik"><TeamCompare d={d} /></Panel>
  const flow = chart && <Panel title="Matchbild"><Momentum d={d} /></Panel>
  const win = core.model && live && <Panel title="Vinstchans"><WinChart d={d} /></Panel>
  if (narrow) return <Cols><Col>{live && <FeedCard d={d} />}{goals}{stats}{done && <Report d={d} />}{done && <Stars d={d} />}{flow}{win}</Col></Cols>
  const map = d.shots?.some((s) => s.x != null) && <Panel title="Skottkarta" more={{ href: `/match/${d.id}/skott`, label: 'Händelser' }}><div className="chart mid"><Rink d={d} /></div></Panel>
  const goalies = <MatchGoalies d={d} />, few = d.goals.length < 6, low = d.goals.length < 4 // the shorter the list of goals, the more cards under it
  const periods = d.periods.length > 0 && <Periods d={d} named={false} />
  const hl = d.hl && safeEmbed(d.hl.embed) ? <Panel title="Sammandrag"><ClipCard c={d.hl} title={`${d.home} ${d.hs}–${d.as} ${d.away}`} big /></Panel> : null
  return (
    <>
      <Cols>
        <Col>{live && <FeedCard d={d} />}{goals}{few && !live && goalies}{(!few || low || live) && periods}</Col>
        <Col>{done && <Report d={d} />}{stats}</Col>
        <Col>{win}{hl}{live && goalies}{done && <Stars d={d} />}</Col>
      </Cols>
      {(flow || map) && <Cols w={flow && map ? 'minmax(0, 2fr) minmax(0, 1fr)' : undefined}>{flow && <Col>{flow}</Col>}{map && <Col>{map}{live || low ? null : few ? periods : goalies}</Col>}</Cols>}
    </>
  )
}

// The line-up card for a coming game: one team at a time, with a label that says whether it is the real line-up yet
function LineupTab({ g, official }: { g: Game; official: { home: import('@/lib/types').Lineup; away: import('@/lib/types').Lineup } | null }) {
  const { core } = useData()
  const [side, setSide] = useTeamSide()
  return (
    <Board>
      <Panel title={<>Uppställning <span className={`lu-status ${official ? 'ok' : ''}`}>{official ? 'Officiell' : 'Trolig'}</span></>} className="wide">
        <TeamToggle home={g.home} away={g.away} side={side} setSide={setSide} panes={{
          home: <div data-lineup="home"><LineupGrid L={official?.home || core.lineups[g.home]} code={g.home} absent /></div>,
          away: <div data-lineup="away"><LineupGrid L={official?.away || core.lineups[g.away]} code={g.away} absent /></div>,
        }} />
      </Panel>
    </Board>
  )
}

function Preview({ g }: { g: Game }) {
  const { core, tName, cur } = useData()
  const ph = g.ph ?? 0.5
  const [lh, la] = expectedGoals(core.model, g.home, g.away)
  const pmf = (l: number) => { const o: number[] = []; let p = Math.exp(-l); for (let k = 0; k < 10; k++) { o.push(p); p *= l / (k + 1) } return o }
  const a = pmf(lh), b = pmf(la)
  const tie = sum(a.map((x, i) => x * b[i]))
  const row = (c: string) => core.standings.find((t) => t.code === c) || { gp: 0, pts: 0, gf: 0, ga: 0 }
  const T = (c: string) => core.teamStats[c] || ({} as Record<string, number>)
  const per = (x: number | undefined, gp: number | undefined) => gp ? x! / gp : null
  const H = row(g.home), A = row(g.away), TH = T(g.home), TA = T(g.away)
  const [hc, ac] = pairColors(g.home, g.away)
  const cmp = (label: string, h: number | null, av: number | null, fmt: (v: number) => string = (v) => dec(v, 2), lowerBetter = false) =>
    <CmpRow key={label} label={label} h={h == null ? '–' : fmt(h)} a={av == null ? '–' : fmt(av)} hv={h ?? 0} av={av ?? 0} lowerBetter={lowerBetter} />
  const topScorers = (c: string) => core.seasons[cur].skaters.filter((p) => p.team === c).sort((x, y) => y.pts - x.pts || y.g - x.g).slice(0, 5)
  const hot = (c: string) => (
    <div className="hot">
      <div className="codes" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}><TeamLink code={c} name /><Form code={c} /></div>
      <ol className="lb">
        {topScorers(c).map((p, i) => (
          <li key={p.id}><span className="r">{i + 1}.</span><TeamBadge code={c} /><Avatar id={p.id} name={p.name} team={c} /><span className="n"><PlayerLink id={p.id} name={p.name} /></span><span className="v">{p.g}+{p.a}</span></li>
        ))}
        {!topScorers(c).length && <li className="faint">Ingen statistik ännu.</li>}
      </ol>
    </div>
  )
  // Each team's number one: the goalie with the most minutes
  const season = core.seasons[cur]
  const goalies = [g.home, g.away].map((c) => season.goalies.filter((x) => x.team === c).sort((x, y) => y.mins - x.mins)[0]).filter(Boolean)
    .map((x) => ({ id: x.id, name: x.name, team: x.team, nums: [['GAA', dec(x.gaa, 2)], ['GSAA', (gsaa(x, season) > 0 ? '+' : '') + dec(gsaa(x, season))], ['Rädd%', dec(x.svp, 1)]] as [string, string][] }))
  const gkCard = goalies.length > 0 && <Panel title="Målvakter"><GoalieRows rows={goalies} /></Panel>
  const stakes = stakesOf(g, core.sim).length > 0 // only for games within the next days
  return (
    <>
    <Cols>
      <Col>
      <Panel title="Vinstchans">
        <div className="wc" style={{ '--hc': hc, '--ac': ac } as React.CSSProperties}>
          <div className="wc-row">
            <div className="wc-team"><TeamBadge code={g.home} size="lg" /><span className="wc-code">{g.home}</span><b className="num">{pctTxt(ph)}</b></div>
            <div className="wc-mid"><span>Övertid</span><b className="num">{pctTxt(tie)}</b></div>
            <div className="wc-team"><TeamBadge code={g.away} size="lg" /><span className="wc-code">{g.away}</span><b className="num">{pctTxt(1 - ph)}</b></div>
          </div>
          <div className="rx-track wc-track"><i style={{ width: `${ph * 100}%` }} /><i style={{ width: `${(1 - ph) * 100}%` }} /></div>
          <div className="wc-foot"><span>Förväntade mål</span><b className="num">{dec(lh, 1)} – {dec(la, 1)}</b></div>
        </div>
      </Panel>
      {stakes ? <Stakes g={g} /> : gkCard}
      </Col>
      <Col>
      <Panel title="Säsongsjämförelse">
        <Cmp home={g.home} away={g.away}>
          {cmp('Poäng per match', per(H.pts, H.gp), per(A.pts, A.gp))}
          {cmp('Gjorda mål per match', per(H.gf, H.gp), per(A.gf, A.gp))}
          {cmp('Insläppta mål per match', per(H.ga, H.gp), per(A.ga, A.gp), undefined, true)}
          {cmp('Skott per match', per(TH.sog, TH.gp), per(TA.sog, TA.gp), (v) => dec(v, 1))}
          {cmp('Powerplay', TH.ppo ? TH.ppg / TH.ppo : null, TA.ppo ? TA.ppg / TA.ppo : null, (v) => pctTxt(v))}
          {cmp('Boxplay', TH.pko ? 1 - TH.ppga / TH.pko : null, TA.pko ? 1 - TA.ppga / TA.pko : null, (v) => pctTxt(v))}
          {cmp('Projicerade poäng', core.sim[g.home]?.proj ?? null, core.sim[g.away]?.proj ?? null, (v) => dec(v, 0))}
          {cmp('Slutspelschans', core.sim[g.home]?.top10 ?? null, core.sim[g.away]?.top10 ?? null, (v) => oddsTxt(v))}
        </Cmp>
      </Panel>
      {stakes && gkCard}
      </Col>
      <Col>
      <Panel title="Form och poängbästa"><div className="hots">{hot(g.home)}{hot(g.away)}</div></Panel>
      </Col>
    </Cols>
    <Cols w="minmax(0, 1fr) minmax(0, 1fr)">{[g.home, g.away].map((c) => <Col key={c}><Hottest team={c} title={`Hetast i ${tName(c)}`} /></Col>)}</Cols>
    <H2H g={g} />
    </>
  )
}

// Head to head this season and in earlier seasons: the wins and goals beside the latest meetings
function H2H({ g }: { g: Game }) {
  const { core, games, cur } = useData()
  const [all, setAll] = useState(false) // the 5 latest meetings, the rest behind a button
  const both = (a: string, b: string) => [a, b].includes(g.home) && [a, b].includes(g.away)
  const meet = [
    ...games.filter((x) => isFinal(x) && both(x.home, x.away)).map((x) => ({ s: cur, d: x.start.slice(0, 10), home: x.home, away: x.away, hs: x.hs!, as: x.as!, ex: x.ot || x.so, id: x.id as string | undefined })),
    ...core.pastGames.filter((x) => both(x[2], x[3])).map((x) => ({ s: x[0], d: x[1], home: x[2], away: x[3], hs: x[4], as: x[5], ex: !!x[6], id: undefined })),
  ].sort((x, y) => y.d.localeCompare(x.d))
  if (!meet.length) return <Panel title="Inbördes möten"><Empty>Lagen har inte mötts i SHL de senaste säsongerna.</Empty></Panel>
  const winsOf = (c: string) => meet.filter((m) => (m.home === c ? m.hs > m.as : m.as > m.hs)).length
  const goalsOf = (c: string) => sum(meet.map((m) => m.home === c ? m.hs : m.as))
  return (
    <Panel title="Inbördes möten">
      <div className="h2h">
        <div className="tiles">
          <div className="tile"><span className="k">{g.home} vinster</span><span className="v">{winsOf(g.home)}</span><span className="s">{goalsOf(g.home)} gjorda mål</span></div>
          <div className="tile"><span className="k">{g.away} vinster</span><span className="v">{winsOf(g.away)}</span><span className="s">{goalsOf(g.away)} gjorda mål</span></div>
          <div className="tile"><span className="k">Möten</span><span className="v">{meet.length}</span><span className="s">sedan {meet[meet.length - 1].s}</span></div>
        </div>
        <div>
        <div className="tscroll">
          <table className="t codes">
            <thead><tr><th className="l ph-x">Säsong</th><th className="l">Datum</th><th className="l">Hemma</th><th>Resultat</th><th className="l">Borta</th></tr></thead>
            <tbody>
              {(all ? meet : meet.slice(0, 5)).map((m, i) => (
                <tr key={i}>
                  <td className="l ph-x">{m.s}</td><td className="l">{fmtDate(m.d)}</td><td className="l"><TeamLink code={m.home} name /></td>
                  <td className="hl">{m.id ? <a href={`/match/${m.id}`}>{m.hs}–{m.as}</a> : `${m.hs}–${m.as}`}{m.ex && <> <span className="faint">ÖT</span></>}</td>
                  <td className="l"><TeamLink code={m.away} name /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {meet.length > 5 && <button className="more" onClick={() => setAll(!all)} aria-expanded={all}>{all ? 'Visa färre' : `Visa alla ${meet.length} möten`}</button>}
        </div>
      </div>
    </Panel>
  )
}
