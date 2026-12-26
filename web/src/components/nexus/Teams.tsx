import type { CSSProperties } from 'react'
import { at, HalfRink } from '@/components/site/HalfRink'
import { SortableTable, type Col } from '@/components/site/SortableTable'
import { TeamBadge } from '@/components/site/TeamBadge'
import { useData } from '@/data/context'
import { metres, type Edge, type Shot } from '@/data/edge'
import { dec, sum } from '@/lib/format'
import styles from './Nexus.module.css'

const xgOf = (s: Shot[]) => sum(s.map((x) => x.xg)), pct1 = (v: number) => dec(v, 1), d2 = (v: number) => dec(v, 2)

// The share of the chances game by game: a bar up is a game with more xG than the opponent
export function XgByGame({ shots }: { shots: Shot[] }) {
  const { core, fav, tName } = useData()
  const rows = core.standings.map((r) => {
    const per = new Map<number, [number, number, string]>()
    for (const s of shots) if (s.game && !s.en && (s.team === r.code || s.opp === r.code)) { const g = per.get(s.gi) ?? [0, 0, s.team === r.code ? s.opp! : s.team]; g[s.team === r.code ? 0 : 1] += s.xg; per.set(s.gi, g) }
    const games = [...per].map(([gi, [f, a, opp]]) => ({ date: shots.find((s) => s.gi === gi)!.game![3], opp, f, a, share: f / Math.max(0.001, f + a) })).sort((a, b) => a.date.localeCompare(b.date))
    return { code: r.code, games: games.slice(-20), share: sum(games.map((g) => g.f)) / Math.max(0.001, sum(games.map((g) => g.f + g.a))) }
  }).filter((r) => r.games.length).sort((a, b) => b.share - a.share)
  return (
    <div className={styles.teams}>
      {rows.map((r) => (
        <a key={r.code} className={`${styles.team} ${r.code === fav ? styles.mine : ''}`} href={`#/lag/${r.code}`}>
          <span><TeamBadge code={r.code} />{r.code}<b className="num">{pct1(r.share * 100)} %</b></span>
          <span className={styles.games} role="img" aria-label={`${tName(r.code)}: ${pct1(r.share * 100)} %`}>{r.games.map((g, i) => <i key={i} className={g.share >= 0.5 ? styles.up : undefined} title={`Mot ${g.opp}: ${d2(g.f)}–${d2(g.a)} xG`} style={{ '--h': `${Math.max(3, Math.min(1, Math.abs(g.share - 0.5) * 3) * 28)}px` } as CSSProperties} />)}</span>
        </a>
      ))}
    </div>
  )
}

// What kind of shots each team takes or gives up
export function ShotMix({ shots, E, against }: { shots: Shot[]; E: Edge; against: boolean }) {
  const { core } = useData(), z = E.model.zones
  const rows = core.standings.map((r) => {
    const s = shots.filter((x) => !x.en && (against ? x.opp : x.team) === r.code), n = Math.max(1, s.length)
    return { code: r.code, n: s.length, avg: xgOf(s) / n * 100, parts: [s.filter((x) => x.xg < z.md).length / n, s.filter((x) => x.xg >= z.md && x.xg < z.hd).length / n, s.filter((x) => x.xg >= z.hd).length / n], dist: sum(s.map(metres)) / n }
  }).filter((r) => r.n).sort((a, b) => (against ? a.avg - b.avg : b.avg - a.avg))
  return (
    <>
      <div className={styles.key}><span><i style={{ background: 'color-mix(in srgb, var(--text) 20%, transparent)' }} />Enkla</span><span><i style={{ background: 'color-mix(in srgb, var(--text) 45%, transparent)' }} />Medel</span><span><i style={{ background: 'var(--text)' }} />Farliga</span><span style={{ marginLeft: 'auto' }}>Chans per skott</span></div>
      <ol className={styles.mix}>{rows.map((r) => (
        <li key={r.code}><a href={`#/lag/${r.code}`} title={`Snittavstånd ${pct1(r.dist)} m`}><TeamBadge code={r.code} />{r.code}<span className={styles.stack}>{r.parts.map((p, i) => <i key={i} style={{ '--w': `${p * 100}%` } as CSSProperties} />)}</span><b className="num">{pct1(r.avg)} %</b></a></li>
      ))}</ol>
    </>
  )
}

// xG split by the state of play, and the percentages that tend to swing back (PDO)
export function UnderTheHood({ shots }: { shots: Shot[] }) {
  const { core, fav, tName } = useData()
  const rows = core.standings.map((r) => {
    const f = shots.filter((s) => !s.en && s.team === r.code), a = shots.filter((s) => !s.en && s.opp === r.code), gp = Math.max(1, r.gp)
    const st = (l: Shot[], k: number) => l.filter((s) => s.str === k), ef = xgOf(st(f, 0)), ea = xgOf(st(a, 0))
    const sh = sum(f.map((s) => s.g)) / Math.max(1, f.length) * 100, sv = (1 - sum(a.map((s) => s.g)) / Math.max(1, a.length)) * 100
    return { code: r.code, team: r.code, name: tName(r.code), n: f.length, ev: ef / Math.max(0.001, ef + ea) * 100, ppx: xgOf(st(f, 1)) / gp, pkx: xgOf(st(a, 1)) / gp, shx: xgOf(st(f, 2)) / gp, sh, sv, pdo: sh + sv }
  }).filter((r) => r.n)
  type R = (typeof rows)[number]
  const cols: Col<R>[] = [
    { k: 'name', label: 'Lag', l: true, asc: true, h: (r) => <a className="teamcell" href={`#/lag/${r.code}`}><TeamBadge code={r.code} size="md" /><div className="nm"><b>{r.code}</b></div></a> },
    { k: 'ev', label: 'xG% 5–5', title: 'Andel av de förväntade målen i lika styrka', f: pct1 },
    { k: 'ppx', label: 'PP xG/M', title: 'Förväntade mål i powerplay per match', f: d2 },
    { k: 'pkx', label: 'BP xG mot/M', title: 'Förväntade mål emot i boxplay per match', asc: true, f: d2 },
    { k: 'shx', label: 'BP xG för/M', title: 'Egna förväntade mål i boxplay per match', f: d2 },
    { k: 'sh', label: 'Skott%', title: 'Andel av skotten på mål som gått in', f: pct1 }, { k: 'sv', label: 'Rädd%', title: 'Andel av skotten emot som räddats', f: pct1 },
    { k: 'pdo', label: 'PDO', title: 'Skott% plus Rädd%. Långt över 100 brukar vara tur som vänder', f: pct1 },
  ]
  return <SortableTable cols={cols} rows={rows} sortKey="ev" fav={fav} minWidth={660} />
}

// How often a shot on goal from each part of the zone goes in, league-wide. Areas with few shots are left empty.
export function GoalRateMap({ shots }: { shots: Shot[] }) {
  const cell = 30, grid = new Map<string, [number, number]>()
  for (const s of shots) {
    if (s.en || s.x < 0 || s.x >= 210 || Math.abs(s.y) >= 150) continue
    const k = `${Math.floor(s.x / cell)}|${Math.floor((s.y + 150) / cell)}`, c = grid.get(k) || [0, 0]
    c[0]++; c[1] += s.g; grid.set(k, c)
  }
  return (
    <div style={{ width: '100%', maxWidth: 600, margin: '0 auto' }}>
      <HalfRink depth={212} label="Målprocent per område">
        {[...grid].filter(([, [n]]) => n >= 8).map(([k, [n, g]]) => {
          const [gx, gy] = k.split('|').map(Number), rate = g / n, p = at({ x: gx * cell, y: gy * cell - 150 }), strong = rate > 0.16
          return (
            <g key={k}>
              <rect x={p.cx + 1} y={p.cy + 1} width={cell - 2} height={cell - 2} rx="6" style={{ fill: `color-mix(in srgb, var(--text) ${Math.round(Math.min(92, 8 + rate * (strong ? 330 : 190)))}%, var(--tile))` }}><title>{`${Math.round(rate * 100)} % av ${n} skott`}</title></rect>
              <text x={p.cx + cell / 2} y={p.cy + cell / 2 + 3.8} textAnchor="middle" style={{ fill: strong ? 'var(--panel)' : 'var(--text)', font: '600 10.5px var(--display)' }}>{Math.round(rate * 100)}</text>
            </g>
          )
        })}
      </HalfRink>
    </div>
  )
}
