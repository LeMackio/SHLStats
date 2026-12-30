import { useMemo, useState, type CSSProperties, type ReactNode } from 'react'
import { Col, Cols } from '@/components/site/Layout'
import { Empty, PageState, Panel, Skeleton } from '@/components/site/Panel'
import { TeamBadge, TeamLink } from '@/components/site/TeamBadge'
import { useData } from '@/data/context'
import { cachedJson, useFile } from '@/data/loaders'
import { fmtDate, sum } from '@/lib/format'
import { pairColors } from '@/lib/teams'
import styles from './Meetings.module.css'

// Möten: everything two teams have done against each other in the regular season since 1975/76. Only reached from a game between them.
type Raw = [season: string, date: string, first: 0 | 1, a: number, b: number, ot: 0 | 1, id?: string]
interface Meet { s: string; d: string; home: string; away: string; hs: number; as: number; ot: boolean; id?: string; own: number; opp: number } // own/opp: as seen by the left team
const files: Record<string, ReturnType<typeof cachedJson<Raw[]>>> = {}
const fileOf = (a: string, b: string) => { const k = [a, b].sort().join('-'); return (files[k] ??= cachedJson<Raw[]>(`h2h/${k}.json`)) }

export function Meetings({ home, away }: { home: string; away: string }) {
  const F = useFile(fileOf(home, away))
  if (F.state === 'loading') return <Skeleton />
  if (F.state === 'error' || !F.data.length) return <PageState icon="later" title="Inga möten ännu" description="Lagen har inte mötts i SHL sedan 1975." />
  return <Page raw={F.data} H={home} A={away} />
}

function Page({ raw, H, A }: { raw: Raw[]; H: string; A: string }) {
  const { tName } = useData()
  const [hc, ac] = pairColors(H, A)
  const [all, setAll] = useState(false)
  const M = useMemo(() => raw.map(([s, d, first, a, b, ot, id]): Meet => {
    const [x, y] = [H, A].sort(), mine = H === x ? a : b, theirs = H === x ? b : a, home = first ? x : y
    return { s, d, home, away: home === H ? A : H, hs: home === H ? mine : theirs, as: home === H ? theirs : mine, ot: !!ot, id, own: mine, opp: theirs }
  }), [raw, H, A])
  const won = (m: Meet, c: string) => (c === H ? m.own > m.opp : m.opp > m.own)
  const wins = (list: Meet[], c: string) => list.filter((m) => won(m, c)).length
  const draws = M.filter((m) => m.own === m.opp).length
  const decades = [...new Set(M.map((m) => m.d.slice(0, 3)))].map((k) => [`${k}0-talet`, M.filter((m) => m.d.startsWith(k))] as const)
  const margin = (c: string) => M.filter((m) => won(m, c)).sort((a, b) => Math.abs(b.own - b.opp) - Math.abs(a.own - a.opp) || b.hs + b.as - a.hs - a.as || b.d.localeCompare(a.d)).slice(0, 3)
  // The longest run of wins in a row, from the oldest meeting on
  const streak = (c: string) => {
    let best: Meet[] = [], run: Meet[] = []
    for (const m of [...M].reverse()) { run = won(m, c) ? [...run, m] : []; if (run.length > best.length) best = run }
    return best
  }
  const most = [...M].sort((a, b) => b.hs + b.as - a.hs - a.as)[0]
  const score = (m: Meet) => <>{m.hs}–{m.as}{m.ot && <small> ÖT</small>}</>
  const line = (m: Meet) => (
    <li key={m.d}><span className="num">{fmtDate(m.d)}</span><span className={styles.pair}><TeamBadge code={m.home} />{m.home}<i>–</i>{m.away}<TeamBadge code={m.away} /></span><b className="num">{score(m)}</b></li>
  )
  const split = (label: ReactNode, h: number, a: number, mid = 0) => (
    <div className={styles.split} key={String(label)}><b className="num">{h}</b><span className={styles.lab}>{label}</span><b className="num">{a}</b>
      <span className={styles.track}><i style={{ flexGrow: h, background: hc }} />{mid > 0 && <i style={{ flexGrow: mid }} />}<i style={{ flexGrow: a, background: ac }} /></span></div>
  )
  const latest = M.slice(0, 20).reverse()
  return (
    <div style={{ '--hc': hc, '--ac': ac } as CSSProperties}>
      <Cols>
        <Col>
          <Panel title="Alla möten">
            <div className={styles.sum}>
              <div className={styles.big}><span><TeamBadge code={H} size="lg" /><b className="num">{wins(M, H)}</b><small>vinster</small></span>{draws > 0 && <span className={styles.draws}><b className="num">{draws}</b><small>oavgjorda</small></span>}<span><TeamBadge code={A} size="lg" /><b className="num">{wins(M, A)}</b><small>vinster</small></span></div>
              {split('Vinster på hemmaplan', wins(M.filter((m) => m.home === H), H), wins(M.filter((m) => m.home === A), A))}
              {split('Vinster efter övertid', wins(M.filter((m) => m.ot), H), wins(M.filter((m) => m.ot), A))}
              {split('Mål', sum(M.map((m) => m.own)), sum(M.map((m) => m.opp)))}
            </div>
          </Panel>
          <Panel title="Vinster per årtionde"><div className={styles.splits}>{decades.map(([k, list]) => split(k, wins(list, H), wins(list, A), list.filter((m) => m.own === m.opp).length))}</div></Panel>
        </Col>
        <Col>
          <Panel title={`Senaste ${latest.length} mötena`}>
            <div className={styles.run} role="img" aria-label={`${tName(H)} ${wins(latest, H)} vinster, ${tName(A)} ${wins(latest, A)}`}>
              {latest.map((m) => <span key={m.d} title={`${fmtDate(m.d)}: ${m.home}–${m.away} ${m.hs}–${m.as}`} className={won(m, H) ? styles.up : won(m, A) ? styles.down : styles.even} />)}
            </div>
          </Panel>
          <Panel title="Längsta sviter">
            <div className={styles.streaks}>{[H, A].map((c) => { const s = streak(c); return <div key={c}><TeamBadge code={c} size="lg" /><b className="num">{s.length}</b><span>{s.length === 1 ? 'vinst i rad' : 'vinster i rad'}<small>{s.length ? `${fmtDate(s[0].d)} – ${fmtDate(s[s.length - 1].d)}` : ''}</small></span></div> })}</div>
          </Panel>
          <Panel title="Största segrar">
            <div className={styles.wins}>
              {[H, A].map((c) => { const l = margin(c); return l.length > 0 && <div key={c}><h3><TeamBadge code={c} />{tName(c)}</h3><ol>{l.map(line)}</ol></div> })}
              <div><h3>Målrikaste matchen</h3><ol>{line(most)}</ol></div>
            </div>
          </Panel>
        </Col>
        <Col>
          <Panel title={`${M.length} matcher`}>
            {M.length ? <div className="tscroll"><table className="t tight codes">
              <thead><tr><th className="l">Datum</th><th className="l">Hemma</th><th>Resultat</th><th className="l">Borta</th></tr></thead>
              <tbody>{(all ? M : M.slice(0, 20)).map((m) => <tr key={m.d}><td className="l">{fmtDate(m.d)}</td><td className="l"><TeamLink code={m.home} /></td><td className="hl">{m.id ? <a href={`/match/${m.id}`}>{score(m)}</a> : score(m)}</td><td className="l"><TeamLink code={m.away} /></td></tr>)}</tbody>
            </table></div> : <Empty>Inga möten ännu.</Empty>}
            {M.length > 20 && <button className="more" onClick={() => setAll(!all)} aria-expanded={all}>{all ? 'Visa färre' : `Visa alla ${M.length} möten`}</button>}
          </Panel>
        </Col>
      </Cols>
    </div>
  )
}
