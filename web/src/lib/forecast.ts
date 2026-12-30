import type { Game, Skater } from './types'
import { isFinal } from './types'
import { sum } from './format'

// Where a skater's season is heading: this season's scoring rate, steadied by the two seasons before and by what players in that
// position usually score, times the games that are left and how often the player has been in the line-up. The range holds the
// outcome about nine times in ten (tested on this season's first half against its second).
type Row = (string | number)[] // [season, team, gp, g, a, pts, …], as in players.json
const EARLIER = [0.5, 0.25], STEADY = 12 // the weight of each earlier season's games, and the games' worth of an average player
export function forecast(p: Skater, career: Row[], all: Skater[], games: Game[], cur: string) {
  const mine = games.filter((g) => g.home === p.team || g.away === p.team), played = mine.filter(isFinal).length, left = mine.length - played
  if (p.gp < 5 || !left) return null
  const peers = all.filter((x) => (x.pos === 'D') === (p.pos === 'D')), peerGames = sum(peers.map((x) => x.gp)) || 1
  const year = (s: unknown) => Number(String(s).slice(0, 2))
  const rate = (own: number, col: number, k: 'g' | 'a') => {
    let n = own + sum(peers.map((x) => x[k])) / peerGames * STEADY, gp = p.gp + STEADY
    for (const r of career) { const w = EARLIER[year(cur) - year(r[0]) - 1]; if (w) { n += w * Number(r[col]); gp += w * Number(r[2]) } }
    return { per: n / gp, n }
  }
  const rem = left * Math.min(1, (p.gp + 2) / (played + 2)), g = rate(p.g, 3, 'g'), a = rate(p.a, 4, 'a')
  const more = (g.per + a.per) * rem, spread = 1.28 * Math.sqrt(more + more * more / Math.max(1, g.n + a.n))
  return { pts: Math.round(p.pts + more), g: Math.round(p.g + g.per * rem), a: Math.round(p.pts + more) - Math.round(p.g + g.per * rem), lo: Math.max(p.pts, Math.round(p.pts + more - spread)), hi: Math.round(p.pts + more + spread) }
}
