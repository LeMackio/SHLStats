import { normName, sum } from '@/lib/format'
import { goalieKey, goalieSeconds } from '@/lib/goalies'
import { isFinal, isLive, type BoxRow, type Game, type GameDetails, type GkRow, type GoalEvent, type Lineup, type PlayerRef, type Season } from '@/lib/types'
import { dataUrl } from './context'
import { LIVE_API, loadLive, type LiveBox, type LiveData } from './live'

// Finished games' details (goals, box score, videos), fetched once each
const cache: Record<string, GameDetails | null> = {}
export const hasGame = (id: string) => id in cache
export const peekGame = (id: string) => cache[id] ?? null

export async function loadGame(id: string): Promise<GameDetails | null> {
  if (id in cache) return cache[id]
  try {
    const r = await fetch(dataUrl(`games/${encodeURIComponent(id)}.json`))
    cache[id] = r.ok ? await r.json() : null
  } catch { cache[id] = null }
  return cache[id]
}

type Side = 'home' | 'away'
export type Lineups = Record<Side, Lineup> | null

// Every player's numbers so far, counted from the events, on top of the official ones when the relay has them (those lag
// a little, so the higher number wins). Without them: whoever is in the line-up or has done something, and only the
// numbers the events tell (no ice time, plus/minus, hits, blocks or face-offs; the table hides those columns).
function liveBox(L: LiveData, ref: (name: unknown, side: Side) => PlayerRef | null, season: Season, official: LiveBox | null, lineups: Lineups) {
  const rows = { home: new Map<string, BoxRow>(), away: new Map<string, BoxRow>() }, gks = { home: new Map<string, GkRow>(), away: new Map<string, GkRow>() }
  const people = new Map([...season.skaters, ...season.goalies].map((p) => [p.id, p]))
  const skater = (side: Side, name: string) => {
    const key = normName(name), id = ref(name, side)?.id ?? null, p = id ? people.get(id) : undefined
    if (!rows[side].has(key)) rows[side].set(key, { id, name, num: p?.num, pos: p?.pos ?? '', g: 0, a: 0, sog: 0, pim: 0, ppg: 0 } as BoxRow)
    return rows[side].get(key)!
  }
  const goalie = (side: Side, name: string) => {
    const key = normName(name)
    if (!gks[side].has(key)) gks[side].set(key, { id: ref(name, side)?.id ?? null, name, ga: 0, soga: 0, svs: 0 })
    return gks[side].get(key)!
  }
  const ev = [...L.events].sort((a, b) => a.p - b.p || String(a.t).localeCompare(String(b.t)))
  const net: Record<Side, string | null> = { home: null, away: null } // who is in goal
  for (const side of ['home', 'away'] as const) {
    for (const p of Object.values({ ...lineups?.[side].F, ...Object.fromEntries(Object.entries(lineups?.[side].D ?? {}).map(([k, v]) => [`d${k}`, v])) }).flat()) Object.assign(skater(side, p.name), { num: p.num, pos: p.pos })
    const first = ev.find((e) => e.type === 'gk' && e.side === side)
    net[side] = (first && !first.in ? String(first.player) : [...(official?.[side].gk ?? [])].sort((a, b) => b.soga - a.soga)[0]?.name ?? lineups?.[side].G?.[0]?.name) ?? null
  }
  for (const e of ev) {
    const side = e.side
    if (!side || e.p > 4) continue
    const other = side === 'home' ? 'away' : 'home', by = e.player ? String(e.player) : null
    if (e.type === 'gk') net[side] = e.in ? by : net[side] === by ? null : net[side]
    if (e.type === 'penalty' && by && !/team/i.test(String(e.desc))) skater(side, by).pim += sum((String(e.desc).match(/\d+/g) ?? []).map(Number))
    if (e.type !== 'goal' && e.type !== 'shot') continue
    if (by) { const r = skater(side, by); r.sog++; if (e.type === 'goal') { r.g++; if (/^PP/.test(String(e.str))) r.ppg = (r.ppg ?? 0) + 1 } }
    if (e.type === 'goal') for (const a of [e.a1, e.a2]) if (a) skater(side, String(a)).a++
    if (net[other] && !e.en) { const k = goalie(other, net[other]!); k.soga++; if (e.type === 'goal') k.ga++; else k.svs++ }
  }
  for (const side of ['home', 'away'] as const) {
    for (const o of official?.[side].box ?? []) {
      const r = skater(side, o.name), counted = { ...r }
      Object.assign(r, o)
      for (const k of ['g', 'a', 'sog', 'pim', 'ppg'] as const) r[k] = Math.max(o[k] ?? 0, counted[k] ?? 0)
    }
    for (const o of official?.[side].gk ?? []) {
      const k = goalie(side, o.name)
      Object.assign(k, { num: o.num, line: o.line, ga: Math.max(o.ga, k.ga), svs: Math.max(o.svs, k.svs) })
      k.soga = k.ga + k.svs
    }
  }
  const toi = goalieSeconds(ev)
  for (const side of ['home', 'away'] as const) for (const k of gks[side].values()) k.toi = toi[goalieKey(side, k.name)]
  const both = <T,>(m: Record<Side, Map<string, T>>) => ({ home: [...m.home.values()], away: [...m.away.values()] })
  return { box: both(rows), gk: both(gks) }
}

// The relay's events in the same shape as a finished game's data, so the pages can show them. Also used for a game that has
// just ended, until the site's own data has it.
export function liveDetails(g: Game, L: LiveData, base: GameDetails | null, season: Season, official: LiveBox | null = null, lineups: Lineups = null): GameDetails {
  const people = [...season.skaters, ...season.goalies]
  const ref = (name: unknown, side: 'home' | 'away'): PlayerRef | null => {
    if (!name) return null
    const n = normName(String(name)), code = g[side]
    const p = people.find((x) => x.team === code && normName(x.name) === n) || people.find((x) => normName(x.name) === n)
    return { id: p?.id || null, name: String(name) }
  }
  const ev = L.events || [], byTime = (a: { p: number; t: string }, b: { p: number; t: string }) => a.p - b.p || a.t.localeCompare(b.t)
  const goals: GoalEvent[] = ev.filter((e) => e.type === 'goal').map((e) => ({
    p: e.p, t: e.t, team: e.side!, scorer: ref(e.player, e.side!), a1: ref(e.a1, e.side!), a2: ref(e.a2, e.side!),
    str: e.str as string | undefined, en: e.en as boolean | undefined, ps: e.ps as boolean | undefined, score: e.score!, x: e.x as number | undefined, y: e.y as number | undefined,
  })).sort(byTime)
  const pens = ev.filter((e) => e.type === 'penalty').map((e) => ({ p: e.p, t: e.t, team: e.side!, player: ref(e.player, e.side!), desc: e.desc as string, off: e.off })).sort(byTime)
  const sog = (side: string, p?: number) => ev.filter((e) => (e.type === 'shot' || (e.type === 'goal' && !e.en)) && e.side === side && (p == null || e.p === p)).length
  const periods = []
  for (let p = 1; p <= Math.max(L.p || 1, ...goals.map((x) => x.p)); p++) {
    periods.push({ p, h: goals.filter((x) => x.p === p && x.team === 'home').length, a: goals.filter((x) => x.p === p && x.team === 'away').length, hs: sog('home', p), as: sog('away', p) })
  }
  const pim = (side: string) => sum(pens.filter((x) => x.team === side).map((x) => parseInt(x.desc) || 0))
  const { box, gk } = liveBox(L, ref, season, official, lineups)
  const total = (side: Side, k: 'fow' | 'hits' | 'blk') => (official ? sum(box[side].map((r) => r[k] ?? 0)) : undefined)
  const team = (side: Side) => ({
    SOG: sog(side), PIM: pim(side), PPG: goals.filter((x) => x.team === side && /^PP/.test(x.str || '')).length,
    NumPP: pens.filter((x) => x.team !== side && /^2/.test(x.desc)).length,
    FOW: total(side, 'fow'), Hits: total(side, 'hits'), BkS: total(side, 'blk'), Saves: gk[side].length ? sum(gk[side].map((r) => r.svs)) : undefined,
  })
  return {
    ...base, box, gk, ot: g.ot, so: g.so,
    id: g.id, home: g.home, away: g.away, hs: L.hs, as: L.as, arena: (L.arena as string) || base?.arena, att: L.att || base?.att,
    goals, pens, periods, team: { home: team('home'), away: team('away') }, live: isFinal(g) ? undefined : L,
    ev: ev.filter((e) => !['goal', 'penalty', 'period'].includes(e.type)),
    shots: ev.filter((e) => e.type === 'shot').map((e) => ({ p: e.p, t: e.t, team: e.side, x: e.x, y: e.y })),
  } as GameDetails
}

// Goals and live state for the finished and live games in a list. A game that has just ended comes from the relay too
export async function detailsFor(games: Game[], season: Season) {
  const out: Record<string, GameDetails | null> = {}
  await Promise.all(games.map(async (g) => {
    if (!isFinal(g) && !isLive(g)) return
    let d = await loadGame(g.id)
    if ((isLive(g) || !d) && LIVE_API) {
      const L = await loadLive(g.id)
      if (L?.events.length) d = liveDetails(g, L, d, season)
    }
    out[g.id] = d
  }))
  return out
}
