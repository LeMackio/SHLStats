import type { Core, MediaData } from '@/lib/types'
import { cachedJson } from './loaders'

// edge.json: shot-level data for the season with every shot's expected goals
export interface Edge {
  season: string
  model: { shots: number; goals: number; xg: number; logLoss: number; baseline: number; auc: number; trainedOn: string[]; zones: { hd: number; md: number }; coef: { name: string; weight: number }[] }
  league: { sa: number; ga: number; xga: number; hd: [number, number]; md: [number, number]; ld: [number, number] }
  ids: string[]
  skaters: Record<string, number[]> // sog, g, xg, dangerous shots, dangerous goals, average distance, longest goal, missed+blocked attempts
  goalies: Record<string, number[]> // sa, ga, xga, dangerous [shots, goals], medium [..], easy [..]
  teams: Record<string, number[]> // gp, sf, gf, xgf, sa, ga, xga, hdf, hda, missed for, blocked for, missed against, blocked against
  shots: (number | string)[][] // shooter, goalie (indexes into ids), x, y, goal, xG in thousandths, team, empty net, strength, game, clip
  games: [string, string, string, string][] // id, home, away, date
  clips: [string, string][] // embed, thumbnail
}
export const edgeFile = cachedJson<Edge>('edge.json')

// x: decimetres out from the goal line, y: sideways, seen from the shooter. str: 0 even, 1 power play, 2 short-handed
export interface Shot { k: number; sh: string | null; gk: string | null; x: number; y: number; g: number; xg: number; team: string; en: number; str: number; gi: number; game: Edge['games'][number] | null; opp: string | null; clip: number }
export const shotsOf = (E: Edge): Shot[] => E.shots.map((s, k) => {
  const game = E.games?.[s[9] as number] || null, team = s[6] as string
  return {
    k, sh: (s[0] as number) >= 0 ? E.ids[s[0] as number] : null, gk: (s[1] as number) >= 0 ? E.ids[s[1] as number] : null, x: s[2] as number, y: s[3] as number,
    g: s[4] as number, xg: (s[5] as number) / 1000, team, en: s[7] as number, str: (s[8] as number) ?? 0, gi: s[9] as number, game, opp: game ? (game[1] === team ? game[2] : game[1]) : null, clip: (s[10] as number) ?? -1,
  }
})
export const metres = (s: { x: number; y: number }) => Math.hypot(s.x, s.y) / 10

// The feed's places are right on the whole, but not for every goal: some are logged by the centre line (two goals in one game on the
// very same spot). A goal on a goalie from outside the blue line is taken as a wrong place, and its distance and chance are not shown.
export const isPlaced = (s: Shot) => !!s.en || s.x <= 190

// Everything there is to watch: every goal of the season with its shot, and every goalie's night with the shots they faced.
// shl.se publishes no videos of saves, so a goalie's night plays the game's highlights.
export interface GoalVideo { kind: 'goal'; id: string; embed: string; thumb: string; date: string; gid: string; name: string; pid: string | null; goalie: string; team: string; opp: string; shot: Shot; gwg: boolean; ot: boolean; placed: boolean; score?: [number, number] }
export interface GoalieNight { kind: 'night'; id: string; embed: string; thumb: string; date: string; gid: string; name: string; pid: string; team: string; opp: string; shots: Shot[]; saves: number; faced: number; above: number }
export type Video = GoalVideo | GoalieNight

export function videosOf(E: Edge, M: MediaData, core: Core): { goals: GoalVideo[]; nights: GoalieNight[] } {
  const S = core.seasons[core.cur], name = new Map([...S.skaters, ...S.goalies].map((p) => [p.id, p.name])), shots = shotsOf(E)
  const info = new Map(M.clips.map((c) => [c.embed, c])), hl = new Map(M.highlights.map((h) => [h.gid, h]))
  const goals: GoalVideo[] = shots.filter((s) => s.g && s.clip >= 0 && s.game).map((s) => {
    const [embed, thumb] = E.clips[s.clip], c = info.get(embed)
    return { kind: 'goal', id: embed, embed, thumb, date: c?.date ?? s.game![3], gid: s.game![0], name: c?.scorer?.name ?? name.get(s.sh ?? '') ?? 'Okänd', pid: s.sh, goalie: name.get(s.gk ?? '') ?? '', team: s.team, opp: s.opp!, shot: s, gwg: !!c?.gwg, ot: c?.p === 4, placed: isPlaced(s), score: c?.score }
  })
  const per = new Map<string, Shot[]>()
  for (const s of shots) if (s.gk && s.game && !s.en) { const k = `${s.gk}|${s.game[0]}`; per.set(k, [...(per.get(k) || []), s]) }
  const nights: GoalieNight[] = []
  for (const [k, list] of per) {
    const [pid, gid] = k.split('|'), h = hl.get(gid)
    if (!h || list.length < 15) continue
    const ga = list.filter((s) => s.g).length
    nights.push({ kind: 'night', id: k, embed: h.embed, thumb: h.thumb ?? '', date: h.date, gid, name: name.get(pid) ?? 'Okänd', pid, team: list[0].opp!, opp: list[0].team, shots: list, saves: list.length - ga, faced: list.length, above: list.reduce((t, s) => t + s.xg, 0) - ga })
  }
  return { goals: goals.sort((a, b) => b.date.localeCompare(a.date)), nights: nights.sort((a, b) => b.above - a.above) }
}
