// Shapes of the data files built by ../fetch-data.mjs. Only the fields the app reads are typed;
// the rest stays open until the pages that use them are ported.

export type GameState = 'pre-game' | 'live' | 'post-game' | string

export interface Game {
  id: string
  start: string // "YYYY-MM-DD HH:MM:SS", Stockholm time
  state: GameState
  home: string
  away: string
  hs?: number | null
  as?: number | null
  ot?: boolean
  so?: boolean
  ph: number // home win probability before the game
  hv?: number // the game has video
  st?: [Outcomes, Outcomes] // games in the next nine days: what is at stake for the home and the away team (lib/stakes.ts)
  arena?: string
  started?: boolean
  [k: string]: unknown
}

// After a win, an overtime loss and a loss: the chance of the top 6, the top 10 and SHL-kval
export type Outcomes = [[number, number, number], [number, number, number], [number, number, number]]

export interface Team {
  code: string
  name: string
  logo?: string
}

export interface Skater {
  id: string
  name: string
  team: string
  pos: string
  num?: number | null
  born?: string
  nat?: string
  jr?: boolean // a junior as shl.se counts them (its stats pages' Junior age group)
  gp: number
  g: number
  a: number
  pts: number
  pim: number
  ppg: number
  gwg: number
  sog: number
  hits: number
  blk: number
  pm: number
  toi: number // seconds per game
  [k: string]: unknown
}

export interface Goalie {
  id: string
  name: string
  team: string
  pos: string
  num?: number | null
  born?: string
  nat?: string
  jr?: boolean
  gpi: number
  w_?: number
  l?: number
  sv: number
  ga: number
  svp: number
  gaa: number
  so: number
  mins: number
  [k: string]: unknown
}

export interface Season {
  skaters: Skater[]
  goalies: Goalie[]
}

export interface Standing {
  code: string
  gp: number
  w: number
  otw: number
  otl: number
  l: number
  gf: number
  ga: number
  pts: number
}

// The season simulation for one team
export interface Sim {
  proj: number // projected points after 52 rounds
  lo: number // 80 % range of points
  hi: number
  top6: number
  top10: number
  rel: number // SHL-kval
  gold: number
  semi: number
  final: number
  rank: number[] // chance of finishing in each place
  qf?: Record<string, number> // likely quarter-final opponents
}

export interface TeamStat {
  gp: number
  sog: number
  sa: number
  ppg: number
  ppo: number
  ppga: number
  pko: number
  fow: number
  fol: number
  hits: number
  pim: number
}

export interface Core {
  updated: string
  cur: string
  prev: string
  teams: Record<string, Team>
  currentTeams: string[]
  games: Game[]
  seasons: Record<string, Season>
  standings: Standing[]
  sim: Record<string, Sim>
  teamStats: Record<string, TeamStat>
  form?: Record<string, [number, number, number]> // a skater's last five games: goals, assists, Game Score per game
  headshots?: Record<string, [string, string]>
  live: { season: string; series: string; type: string }
  news?: NewsItem[]
  highlights?: Highlight[]
  recentClips?: GoalClip[]
  lineups: Record<string, Lineup>
  rosters: Record<string, RosterPlayer[]>
  out?: Record<string, Out>
  coaches?: Record<string, { id: string; name: string; nat?: string; head?: 1 }[]>
  history: Record<string, { played: number; t: Record<string, [number, number, number, number]> }> // per day: [top6, top10, gold, proj]
  seasonOrder: string[]
  pastStandings: Record<string, (Standing & { rank: number })[]>
  pastGames: [string, string, string, string, number, number, number][] // season, date, home, away, hs, as, ot
  model?: Model
  [k: string]: unknown
}

export interface NewsItem { id: string; title: string; intro: string; date: string; label?: string; url: string; img?: string; en?: InEnglish }
export interface InEnglish { title: string; intro: string; url: string; label?: string } // from english.shl.se (lib/news.ts)

// A video clip (goal or highlights) on SHL's video host
export interface Clip {
  id?: string
  embed: string
  thumb?: string
  dur?: number
}
export interface Highlight extends Clip { gid: string; date: string; home: string; away: string; hs: number; as: number }
export interface GoalClip extends Clip {
  gid: string; date: string; p: number; t: string; team: string; opp: string; score: [number, number]
  scorer?: { id: string | null; name: string; num?: number }; str?: string; gwg?: number
  xg?: number | null; en?: number // media.json only
}

export interface LineupPlayer { id: string | null; name: string; num?: number | null; pos?: string }
export interface Lineup { F?: Record<string, LineupPlayer[]>; D?: Record<string, LineupPlayer[]>; G?: LineupPlayer[] }
// Why a player is missing and for how long, in Swedish and English (absence.mjs). back: available again since the latest game
export interface Out { r?: [string, string]; t?: [string, string]; d?: string; url?: string; jvm?: 1; back?: 1 }
export interface RosterPlayer { id: string; name: string; num?: number | null; pos: string; nat?: string }

// players.json
export interface Bio { name: string; pos: string; team: string; num?: number | null; born?: string; nat?: string; h?: number; w?: number }
export interface PlayersData {
  bios: Record<string, Bio>
  career: Record<string, (string | number)[][]> // [season, team, gp, g, a, pts, pm, pim, sog, toi, ppg]
  goalieCareer: Record<string, (string | number)[][]> // [season, team, gp, sv, ga, svp, gaa, so, w, l, mins]
  gamelogs: Record<string, (string | number)[][]> // [gameId, team, opp, home, g, a, pm, toi, sog, pim, hits, blk] (ids and codes as strings)
  goalieLogs: Record<string, (string | number)[][]> // [gameId, team, opp, home, ga, shots, saves]
  goalClips: Record<string, [string, string, string, string, string, string][]> // [gid, clipId, thumb, embed, date, opp]
}

// teams.json
export interface TeamNews { src: string; date: string; title: string; intro: string; url: string; img?: string; en?: InEnglish }
export interface TeamsData {
  logs: Record<string, (string | number | null)[][]> // [gameId, home, gf, ga, xgf, xga, ppg, ppo, ppga, pko]
  news: Record<string, TeamNews[]>
  history?: Record<string, ClubHistory>
  names?: Record<string, string> // every club in the loaded seasons (upper-case code → name), for opponents no longer in SHL
  lines?: Record<string, { F: TeamLine[]; D: TeamLine[] }> // the forward lines and defence pairs used most
  poRounds?: string[] // playoff result names by rounds from the final: Guld, Final, Semifinal …
}
export type TeamLine = [string[], string[], number, number, number] // ids, names, games as a line, goals for and against with all of them on the ice (even strength)
export interface ClubHistory {
  titles?: [number, number, string][] // every SM final since 1922: [year, 0 = SM-guld / 1 = lost, the other finalist]
  // [label, rank, gp, w, otw, otl, l, gf, ga, pts, teams, top scorer, id, pts, playoff result (rounds from the final: 0 = champion, 1 = final …, null = none)], newest first
  seasons: [string, number, number, number, number, number, number, number, number, number, number, string | null, string | null, number | null, number | null][]
  leaders: [string | null, string, number, number, number, number, number][] // [id, name, gp, g, a, pts, seasons]
  goalies: [string | null, string, number, number, number, number | null, number][] // [id, name, gp, w, so, sv%, seasons]
  vs: [string, number, number, number, number, number][] // [opp, gp, w, l, gf, ga]
}

// media.json
export interface MediaData { clips: GoalClip[]; highlights: Highlight[] }

export interface PlayerRef { id: string | null; name: string }

export interface GoalEvent {
  p: number // period (4 = overtime, 5 = shootout)
  t: string // game clock "mm:ss"
  team: 'home' | 'away'
  scorer?: PlayerRef | null
  a1?: PlayerRef | null
  a2?: PlayerRef | null
  score: [number, number]
  str?: string
  en?: boolean
  ps?: boolean
  clip?: Clip
}

export interface BoxRow { id: string | null; name: string; num?: number | null; pos: string; line?: number; g: number; a: number; pm: number; toi: number; sog: number; pim: number; ppg?: number; hits: number; blk: number; fow: number; fol: number }
export interface GkRow { id: string | null; name: string; num?: number | null; line?: number; ga: number; soga: number; svs: number; toi?: number }
export interface PenaltyEvent { p: number; t: string; team: 'home' | 'away'; player?: PlayerRef | null; desc: string; off?: string }
export interface PeriodRow { p: number; h: number; a: number; hs?: number; as?: number }
export interface ShotEvent { p: number; t: string; team: 'home' | 'away'; x?: number; y?: number }
export type TeamGameStats = Partial<Record<'SOG' | 'PIM' | 'PPG' | 'NumPP' | 'FOW' | 'Hits' | 'BkS' | 'Saves', number>>

// data/games/<id>.json (finished games), or the live relay's data in the same shape
export interface GameDetails {
  id: string
  home: string
  away: string
  hs?: number
  as?: number
  ot?: boolean
  so?: boolean
  arena?: string
  att?: number
  goals: (GoalEvent & { x?: number; y?: number })[]
  pens: PenaltyEvent[]
  periods: PeriodRow[]
  shots: ShotEvent[]
  team: { home: TeamGameStats; away: TeamGameStats }
  box: { home: BoxRow[]; away: BoxRow[] }
  gk: { home: GkRow[]; away: GkRow[] }
  xg?: [number, number, number, number, number, number] | null // xG home, away, dangerous chances home, away, shots home, away
  hl?: Clip | null
  ev?: import('@/data/live').LiveEvent[] // the other events: shots, misses, blocks, goalie changes, timeouts, the shootout
  live?: import('@/data/live').LiveData // only while the game is being played
}

// The team ratings behind the game odds
export interface Model { L: number; HOME: number; AWAY: number; rating: Record<string, { att: number; def: number }> }

export const isFinal = (g: Game) => g.state === 'post-game' && typeof g.hs === 'number'
export const isLive = (g: Game) => g.state !== 'pre-game' && !isFinal(g)
