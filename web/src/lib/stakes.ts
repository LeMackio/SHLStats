import type { Game } from './types'

const KINDS = ['Topp 6', 'Slutspel', 'SHL-kval'] as const

// What a coming game means for one of its teams, by the race it matters most in: the chance after a win, an overtime loss and a loss
export interface Stake { code: string; kind: (typeof KINDS)[number]; now: number; win: number; otl: number; loss: number; swing: number }
export function stakesOf(g: Game, sim: Record<string, { top6: number; top10: number; rel: number }>): Stake[] {
  return (g.st || []).map((s, i) => {
    const code = i ? g.away : g.home, now = [sim[code].top6, sim[code].top10, sim[code].rel]
    const k = [1, 0, 2].reduce((a, b) => (Math.abs(s[0][b] - s[2][b]) > Math.abs(s[0][a] - s[2][a]) ? b : a))
    return { code, kind: KINDS[k], now: now[k], win: s[0][k], otl: s[1][k], loss: s[2][k], swing: Math.abs(s[0][k] - s[2][k]) }
  })
}
