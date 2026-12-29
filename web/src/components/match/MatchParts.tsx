import { pick } from '@/i18n'
import type { ReactNode } from 'react'
import { Board } from '@/components/site/Layout'
import { Empty, Panel } from '@/components/site/Panel'
import { PlayerFeature } from '@/components/site/Leaders'
import { ClipCard, LineupGrid } from '@/components/site/Pieces'
import { SortableTable, type Col } from '@/components/site/SortableTable'
import { Avatar, PlayerLink, TeamBadge, TeamLink } from '@/components/site/TeamBadge'
import { TeamToggle } from '@/components/site/TeamToggle'
import { useTeamSide } from '@/lib/pageState'
import { useData } from '@/data/context'
import { dec, mmss, POS_SHORT, signed } from '@/lib/format'
import { safeEmbed } from '@/lib/game'
import { OFFENCE, recapFacts, recapText, threeStars } from '@/lib/match'
import { shortName, strengthTag } from '@/lib/stats'
import { pairColors } from '@/lib/teams'
import type { BoxRow, GameDetails, Lineup, LineupPlayer } from '@/lib/types'
import { useNarrow } from '@/lib/useNarrow'

const PLAY = <svg className="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l10.5-6.5z" fill="currentColor" /></svg>
const cssVars = (v: Record<string, string>) => v as React.CSSProperties

// The goals, period by period. Every row has the same columns (time, scorer, score, video), and the video
// slot is kept even without a clip, so the scores always line up.
export function GoalList({ d }: { d: GameDetails }) {
  if (!d.goals.length) return <Empty>Inga mål i matchen.</Empty>
  const pName = (p: number) => p === 4 ? 'Övertid' : p >= 5 ? 'Straffar' : `Period ${p}`
  const periods = [...new Set(d.goals.map((x) => x.p))].sort()
  const [hc, ac] = pairColors(d.home, d.away)
  // No videos at all (e.g. during a game): no video column, so the score sits at the edge
  const anyClip = d.goals.some((x) => x.clip && safeEmbed(x.clip.embed))
  return (
    <div className={`glist ${anyClip ? '' : 'novid'}`}>
      {periods.flatMap((p) => [
        <h4 key={`p${p}`} className="gl-per">{pName(p)}</h4>,
        ...d.goals.filter((x) => x.p === p).map((x, i) => {
          const team = d[x.team], st = strengthTag(x), home = x.team === 'home'
          const assists = [x.a1, x.a2].filter(Boolean)
          const clip = x.clip && safeEmbed(x.clip.embed) ? x.clip : null
          return (
            <div key={`${p}-${i}`} className="gl-row" style={cssVars({ '--gc': home ? hc : ac })}>
              <span className="gl-t num">{x.p >= 5 ? 'Straff' : x.t}</span>
              <span className="gl-av"><Avatar id={x.scorer?.id} name={x.scorer?.name || '?'} team={team} /><TeamBadge code={team} /></span>
              <div className="gl-who">
                <span className="gl-name"><PlayerLink id={x.scorer?.id} name={x.scorer?.name || 'Okänd'} />{st && <span className="tag">{st}</span>}</span>
                <small>{assists.length ? <>Assist: {assists.map((a, k) => <span key={k}>{k > 0 && ', '}<PlayerLink id={a!.id} name={a!.name} /></span>)}</> : 'Ingen assist'}</small>
              </div>
              <span className="gl-sc num"><b className={home ? 'on' : ''}>{x.score[0]}</b><i>–</i><b className={home ? '' : 'on'}>{x.score[1]}</b></span>
              {anyClip && (
                <span className="gl-play">
                  {clip
                    ? <button className="playic" data-embed={clip.embed} data-title={`${x.scorer?.name || 'Mål'} ${x.score[0]}–${x.score[1]}`} aria-label="Spela upp målet">{PLAY}</button>
                    : <span className="gl-novid" title="Ingen video">–</span>}
                </span>
              )}
            </div>
          )
        }),
      ])}
    </div>
  )
}

// One stat as a split bar: home's share on the left in its colour, away's on the right
export function CmpRow({ label, h, a, hv, av, lowerBetter = false }: { label: string; h: ReactNode; a: ReactNode; hv: number; av: number; lowerBetter?: boolean }) {
  const tot = hv + av, hp = tot ? (lowerBetter ? av : hv) / tot * 100 : 50
  return (
    <div className="cmp-row"><span className="v">{h}</span>
      <div className="mid"><span className="lbl">{label}</span><div className="cmp-bar"><i style={{ width: `${hp}%` }} /><i style={{ width: `${100 - hp}%` }} /></div></div>
      <span className="v">{a}</span></div>
  )
}
export function Cmp({ home, away, children, className = '' }: { home: string; away: string; children: ReactNode; className?: string }) {
  const [hc, ac] = pairColors(home, away)
  return (
    <div className={`cmp ${className}`} style={cssVars({ '--h-color': hc, '--a-color': ac })}>
      <div className="cmp-row cmp-head"><span className="v"><TeamBadge code={home} size="md" /></span><span /><span className="v"><TeamBadge code={away} size="md" /></span></div>
      {children}
    </div>
  )
}

export function TeamCompare({ d }: { d: GameDetails }) {
  const H = d.team.home || {}, A = d.team.away || {}
  const has = (k: keyof typeof H) => H[k] != null || A[k] != null // live games only have some of the numbers
  const row = (label: string, k: keyof typeof H) => <CmpRow label={label} h={H[k] ?? 0} a={A[k] ?? 0} hv={H[k] || 0} av={A[k] || 0} />
  return (
    <Cmp home={d.home} away={d.away}>
      {row('Skott på mål', 'SOG')}
      <CmpRow label="Powerplay" h={`${H.PPG ?? 0}/${H.NumPP ?? 0}`} a={`${A.PPG ?? 0}/${A.NumPP ?? 0}`} hv={H.PPG || 0} av={A.PPG || 0} />
      {has('FOW') && row('Vunna tekningar', 'FOW')}
      {has('Hits') && row('Tacklingar', 'Hits')}
      {has('BkS') && row('Blockerade skott', 'BkS')}
      {row('Utvisningsminuter', 'PIM')}
      {has('Saves') && row('Räddningar', 'Saves')}
    </Cmp>
  )
}

// Match report (finished games): the game in a few sentences, and the xG
export function Report({ d }: { d: GameDetails }) {
  const { tName } = useData()
  if (!d.goals.length || d.hs === d.as) return null
  const text = recapText(d, recapFacts(d), tName)
  const [hc, ac] = pairColors(d.home, d.away)
  let xg: ReactNode = null
  if (d.xg) {
    const [xh, xa, hdh, hda, sh, sa] = d.xg, hp = xh + xa ? xh / (xh + xa) * 100 : 50, win = xh >= xa ? d.home : d.away
    xg = (
      <div className="rx" style={cssVars({ '--hc': hc, '--ac': ac })}>
        <div className="rx-head"><h3>Förväntade mål (xG)</h3><span className="rx-win"><TeamBadge code={win} />{tName(win)} vann chanskampen</span></div>
        <div className="rx-bar"><span className="num">{dec(xh, 2)}</span><div className="rx-track"><i style={{ width: `${hp}%` }} /><i style={{ width: `${100 - hp}%` }} /></div><span className="num">{dec(xa, 2)}</span></div>
        <div className="rx-sub"><span><TeamBadge code={d.home} />{d.hs} mål</span><span>Farliga chanser {hdh}–{hda} · Skott på mål {sh}–{sa}</span><span>{d.as} mål<TeamBadge code={d.away} /></span></div>
      </div>
    )
  }
  return (
    <Panel title="Matchrapport" className="recap">
      <p className="recap-lead">{text[0]}</p>
      {text.length > 1 && <p className="recap-text">{text.slice(1).join(' ')}</p>}
      {xg}
    </Panel>
  )
}

export function Stars({ d }: { d: GameDetails }) {
  const stars = d.goals.length && d.hs !== d.as ? threeStars(recapFacts(d)) : []
  const { core, cur } = useData()
  if (!stars.length) return null
  // The first star large, the other two on the card's band
  const [one, ...rest] = stars, S = core.seasons[cur]
  const who = [...S.skaters, ...S.goalies].find((p) => p.id === one.id)
  return (
    <PlayerFeature title="Matchens tre stjärnor" p={{ id: one.id || '', name: one.name, team: one.team, pos: who?.pos || '', num: who?.num }} value={one.value} label={one.label}>
      <ol className="rstars">
        {rest.map((r, i) => (
          <li key={i}>
            <Avatar id={r.id} name={r.name} team={r.team} size="md" />
            <div className="rs-who">{r.id ? <PlayerLink id={r.id} name={r.name} /> : <b>{r.name}</b>}<small><TeamBadge code={r.team} />{r.line}</small></div>
          </li>
        ))}
      </ol>
    </PlayerFeature>
  )
}

// Goalies as rows: who, and up to three numbers with the last one large
export function GoalieRows({ rows }: { rows: { id?: string | null; name: string; team: string; nums: [string, string | number][] }[] }) {
  return (
    <div className="gks">
      {rows.map((r) => (
        <div key={`${r.team}${r.name}`} className="gk-row">
          <Avatar id={r.id} name={r.name} team={r.team} size="md" />
          <div className="rs-who"><PlayerLink id={r.id} name={r.name} /><small><TeamBadge code={r.team} />{r.team}</small></div>
          <dl>{r.nums.map(([k, v]) => <div key={k}><dt>{k}</dt><dd className="num">{v}</dd></div>)}</dl>
        </div>
      ))}
    </div>
  )
}
export function MatchGoalies({ d }: { d: GameDetails }) {
  const rows = (['home', 'away'] as const).flatMap((s) => (d.gk[s] || []).filter((r) => r.soga > 0).map((r) => ({ id: r.id, name: r.name, team: d[s],
    nums: [['Skott', r.soga], ['Insl.', r.ga], ['Rädd%', dec(r.svs / r.soga * 100, 1)]] as [string, string | number][] })))
  return rows.length ? <Panel title="Målvakter"><GoalieRows rows={rows} /></Panel> : null
}

export function MatchVideo({ d }: { d: GameDetails }) {
  const { tName } = useData()
  const clips = d.goals.filter((x) => x.clip)
  if (!clips.length && !d.hl) return <Panel title="Video"><Empty>Inga videor publicerade för den här matchen ännu. De brukar komma någon timme efter slutsignalen.</Empty></Panel>
  return (
    <Board>
      {d.hl && <Panel title="Sammandrag" className="wide"><ClipCard c={d.hl} title={`${tName(d.home)} ${d.hs}–${d.as} ${tName(d.away)}`} big /></Panel>}
      {clips.length > 0 && (
        <Panel title="Alla mål" className="wide">
          <div className="clips">
            {clips.map((x, i) => (
              <ClipCard key={i} c={x.clip} title={`${x.scorer?.name || 'Mål'} ${x.score[0]}\u2060–\u2060${x.score[1]}`}
                sub={`${d[x.team]} · ${x.p <= 3 ? 'period ' + x.p : x.p === 4 ? 'övertid' : 'straffar'} ${x.t}${strengthTag(x) ? ' · ' + strengthTag(x) : ''}`} />
            ))}
          </div>
        </Panel>
      )}
    </Board>
  )
}

type BoxR = BoxRow & { pts: number; fo: number | null }
function BoxTable({ d, side }: { d: GameDetails; side: 'home' | 'away' }) {
  const narrow = useNarrow()
  const team = d[side]
  const rows: BoxR[] = (d.box[side] || []).map((r) => ({ ...r, pts: r.g + r.a, fo: r.fow + r.fol ? r.fow / (r.fow + r.fol) : null }))
  if (!rows.length) return <Empty>Inget har hänt ännu.</Empty>
  const known = (k: string) => k === 'fo' ? rows.some((r) => r.fow != null) : rows.some((r) => r[k as keyof BoxR] != null) // during a game some numbers can be missing
  const cols = ([
  
    { k: 'name', label: 'Spelare', l: true, asc: true, h: (r) => <div className="pcell"><Avatar id={r.id} name={r.name} team={team} /><div><PlayerLink id={r.id} name={r.name} /><br /><small>#{r.num ?? '–'} · {POS_SHORT[r.pos] || ''}</small></div></div> },
    { k: 'g', label: pick('M', 'G'), title: 'Mål' }, { k: 'a', label: 'A', title: 'Assist' }, { k: 'pts', label: 'P', title: 'Poäng' },
    { k: 'pm', label: '+/-', f: signed }, { k: 'sog', label: 'Skott' }, { k: 'pim', label: 'Utv', title: 'Utvisningsminuter' },
    { k: 'toi', label: 'Istid', f: mmss }, { k: 'hits', label: 'Tackl.' }, { k: 'blk', label: 'Block' },
    { k: 'fo', label: 'Tekn%', f: (v: number) => dec(v * 100, 0) },
  ] as Col<BoxR>[]).filter((c) => known(c.k))
  const use = narrow
    ? [{ k: 'name', label: 'Spelare', l: true, asc: true, h: (r: BoxR) => <div className="pcell rankcell"><Avatar id={r.id} name={r.name} team={team} /><div className="rk-nm"><PlayerLink id={r.id} name={shortName(r.name)} /><small>#{r.num ?? '–'} · {POS_SHORT[r.pos] || ''}</small></div></div> } as Col<BoxR>,
      ...cols.filter((c) => ['g', 'a', 'pts', 'sog'].includes(c.k))]
    : cols
  return <SortableTable cols={use} rows={rows.map((r) => ({ ...r, team: undefined }))} sortKey={narrow || !known('toi') ? 'pts' : 'toi'} />
}

// Uppställning for a played or live game: the lines each team used (from the game's player list)
const ORDER: Record<string, number> = { LW: 0, C: 1, CE: 1, RW: 2, LD: 0, RD: 1 }
function linesOf(d: GameDetails, side: 'home' | 'away'): Lineup | null {
  const box = d.box?.[side] || []
  if (!box.some((p) => p.line != null)) return null
  const F: Record<string, LineupPlayer[]> = {}, D: Record<string, LineupPlayer[]> = {}
  for (const p of box) ((/D$/.test(p.pos) ? (D[p.line ?? ''] ??= []) : (F[p.line ?? ''] ??= []))).push(p)
  for (const grp of [F, D]) for (const k in grp) grp[k].sort((a, b) => (ORDER[a.pos || ''] ?? 1) - (ORDER[b.pos || ''] ?? 1))
  const G = [...(d.gk?.[side] || [])].sort((a, b) => (b.soga || 0) - (a.soga || 0) || (a.line ?? 9) - (b.line ?? 9)).map((x) => ({ ...x, pos: 'GK' }))
  return { F, D, G }
}

export function MatchPlayers({ d, official }: { d: GameDetails; official?: { home: Lineup; away: Lineup } | null }) {
  const narrow = useNarrow()
  const [side, setSide] = useTeamSide()
  const gkRows = (['home', 'away'] as const).flatMap((s) => (d.gk[s] || []).filter((r) => r.soga > 0).map((r) => ({ ...r, team: d[s] })))
  return (
    <Board>
      {gkRows.length > 0 && <Panel title="Målvakter" className="wide">
        <div className="tscroll">
          <table className="t" id="gk-table">
            <thead><tr><th className="l">Målvakt</th><th>Skott</th><th className="ph-x">Räddn.</th><th>Insl.</th><th>Rädd%</th></tr></thead>
            <tbody>
              {gkRows.map((r, i) => (
                <tr key={i}>
                  <td className="l"><div className="pcell"><TeamBadge code={r.team} />{!narrow && <Avatar id={r.id} name={r.name} team={r.team} />}<PlayerLink id={r.id} name={narrow ? shortName(r.name) : r.name} /></div></td>
                  <td>{r.soga}</td><td className="ph-x">{r.svs}</td><td>{r.ga}</td><td className="hl">{dec(r.svs / r.soga * 100, 1)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>}
      <Panel title="Spelare" className="wide">
        <TeamToggle home={d.home} away={d.away} side={side} setSide={setSide} panes={{ home: <BoxTable d={d} side="home" />, away: <BoxTable d={d} side="away" /> }} />
      </Panel>
      {/* Phones: the line-ups under the players' stats */}
      {narrow && (
        <Panel title="Uppställning" className="wide">
          <TeamToggle home={d.home} away={d.away} side={side} setSide={setSide}
            panes={{ home: <LineupGrid L={linesOf(d, 'home') || official?.home} code={d.home} absent={!!d.live} />, away: <LineupGrid L={linesOf(d, 'away') || official?.away} code={d.away} absent={!!d.live} /> }} />
        </Panel>
      )}
    </Board>
  )
}

// Goals and shots on goal per period in one table: goals large, shots under them
export function Periods({ d, named = true }: { d: GameDetails; named?: boolean }) {
  const narrow = useNarrow()
  const cell = (g: number, sh?: number) => <><b className="num">{g}</b><small className="num">{sh ?? '–'} skott</small></>
  return (
    <Panel title="Mål och skott per period">
      {d.periods.length ? (
        <div className="tscroll">
          <table className="t pertab">
            <thead><tr><th className="l">Lag</th>{d.periods.map((p) => <th key={p.p}>{p.p <= 3 ? `P${p.p}` : p.p === 4 ? 'ÖT' : 'STR'}</th>)}<th>Totalt</th></tr></thead>
            <tbody>
              {(['home', 'away'] as const).map((s) => (
                <tr key={s}>
                  <td className="l"><TeamLink code={d[s]} name={named && !narrow} /></td>
                  {d.periods.map((p) => p.p >= 5
                    ? <td key={p.p}><b className="num">{s === 'home' ? p.h : p.a}</b><small>straffar</small></td>
                    : <td key={p.p}>{cell(s === 'home' ? p.h : p.a, s === 'home' ? p.hs : p.as)}</td>)}
                  <td className="hl">{cell((s === 'home' ? d.hs : d.as) ?? 0, d.team[s].SOG)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : <Empty>Ingen periodstatistik.</Empty>}
    </Panel>
  )
}

export function MatchEvents({ d }: { d: GameDetails }) {
  return (
    <Board>
      <Panel title="Skottkarta" className="wide">
        <div className="chart"><Rink d={d} /></div>
      </Panel>
      <Panel title="Utvisningar">
        {d.pens.length ? (
          <div className="timeline">
            {d.pens.map((x, i) => (
              <div className="ev" key={i}>
                <span className="t">P{x.p} {x.t}</span><TeamBadge code={d[x.team]} />
                <div className="who">{x.player ? <PlayerLink id={x.player.id} name={x.player.name} /> : 'Lagstraff'}<small>{OFFENCE[x.off || ''] || x.off}</small></div>
                <span className="muted">{x.desc.replace(/\(?Team Penalty\)?/, '').replace(/\bGM\b|Game Misconduct/, 'Game misconduct').trim()}</span>
              </div>
            ))}
          </div>
        ) : <Empty>Inga utvisningar.</Empty>}
      </Panel>
      <Periods d={d} />
    </Board>
  )
}

// Shot map: a 60 × 30 m rink in 0.1 m units; x in the data is the distance from the attacked goal line
export function Rink({ d }: { d: GameDetails }) {
  const { tName, teams } = useData()
  const W = 600, H = 300, GL = 40
  const [hc, ac] = pairColors(d.home, d.away), col = (s: string) => s === 'home' ? hc : ac
  const pt = (s: string, e: { x?: number; y?: number }) => s === 'home' ? [W - GL - e.x!, H / 2 - e.y!] : [GL + e.x!, H / 2 + e.y!]
  return (
    <>
      <svg viewBox={`-4 -4 ${W + 8} ${H + 8}`} role="img" aria-label={`Skottkarta: ${tName(d.home)} anfaller åt höger, ${tName(d.away)} åt vänster`}>
        <rect x="0" y="0" width={W} height={H} rx="84" style={{ fill: 'var(--panel-2)', stroke: 'var(--line)' }} strokeWidth="2" />
        <line x1={W / 2} x2={W / 2} y1="0" y2={H} style={{ stroke: 'color-mix(in srgb, var(--bad) 55%, transparent)' }} strokeWidth="4" />
        <line x1={W / 2 - 71} x2={W / 2 - 71} y1="0" y2={H} style={{ stroke: 'var(--ice-blue)' }} strokeWidth="4" />
        <line x1={W / 2 + 71} x2={W / 2 + 71} y1="0" y2={H} style={{ stroke: 'var(--ice-blue)' }} strokeWidth="4" />
        <circle cx={W / 2} cy={H / 2} r="45" style={{ fill: 'none', stroke: 'var(--line)' }} strokeWidth="2" />
        <line x1={GL} x2={GL} y1="12" y2={H - 12} style={{ stroke: 'color-mix(in srgb, var(--bad) 45%, transparent)' }} strokeWidth="2" />
        <line x1={W - GL} x2={W - GL} y1="12" y2={H - 12} style={{ stroke: 'color-mix(in srgb, var(--bad) 45%, transparent)' }} strokeWidth="2" />
        {[[GL + 60, 80], [GL + 60, 220], [W - GL - 60, 80], [W - GL - 60, 220]].map(([cx, cy], i) => <circle key={i} cx={cx} cy={cy} r="45" style={{ fill: 'none', stroke: 'var(--line)' }} strokeWidth="2" />)}
        <path d={`M${GL} 132 a18 18 0 0 1 0 36`} style={{ fill: 'color-mix(in srgb, var(--ice-blue) 35%, transparent)' }} />
        <path d={`M${W - GL} 132 a18 18 0 0 0 0 36`} style={{ fill: 'color-mix(in srgb, var(--ice-blue) 35%, transparent)' }} />
        {/* Each team's logo in the zone it attacks, so the map reads without a caption: away attacks left, home right */}
        {teams[d.away]?.logo && <image href={teams[d.away].logo} x={W / 2 - 71 - 150} y={H / 2 - 60} width="120" height="120" opacity="0.12" />}
        {teams[d.home]?.logo && <image href={teams[d.home].logo} x={W / 2 + 71 + 30} y={H / 2 - 60} width="120" height="120" opacity="0.12" />}
        {d.shots.filter((s) => s.x != null).map((s, i) => { const [x, y] = pt(s.team, s); return <circle key={`s${i}`} cx={x} cy={y} r="5" style={{ fill: col(s.team), opacity: 0.6, stroke: 'var(--panel)' }} strokeWidth="1" /> })}
        {d.goals.filter((g) => g.x != null).map((g, i) => {
          const [x, y] = pt(g.team, g)
          return <g key={`g${i}`} transform={`translate(${x} ${y})`}><circle r="9" style={{ fill: col(g.team), stroke: 'var(--text)' }} strokeWidth="2" /><title>{`Mål: ${g.scorer?.name || ''} (${g.t})`}</title></g>
        })}
      </svg>
    </>
  )
}
