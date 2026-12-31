import type { GoalEvent, Goalie, Season, Skater } from './types'
import { dec, sum } from './format'

// Goalies need this many games to count in the leader lists: 30 % of the most games anyone has played
export const goalieMinGp = (goalies: Goalie[]) => Math.max(1, Math.round(Math.max(0, ...goalies.map((g) => g.gpi)) * 0.3))

// League save percentage, and saves above what an average SHL goalie would have made (goals saved above average)
export const lgSv = (goalies: Goalie[]) => {
  const sv = sum(goalies.map((g) => g.sv)), ga = sum(goalies.map((g) => g.ga))
  return sv / Math.max(1, sv + ga)
}
export const gsaa = (g: Pick<Goalie, 'sv' | 'ga'>, season: Season) => g.sv - (g.sv + g.ga) * lgSv(season.goalies)

// One game's goals against per 60 minutes (null without minutes) and saves above average, as text
export const gaaTxt = (ga: number, toi?: number | null) => (toi ? dec(ga * 3600 / toi, 2) : '–')
export const gsaaTxt = (sv: number, ga: number, season: Season) => { const v = gsaa({ sv, ga }, season); return (v > 0 ? '+' : '') + dec(v, 1) }

// "Lucas Elvenes" → "L. Elvenes" (phones)
export const shortName = (n?: string | null) => {
  const p = String(n || '').trim().split(/\s+/)
  return p.length > 1 ? `${p[0][0]}. ${p.slice(1).join(' ')}` : String(n || '')
}

// Placement colours: white for the playoff places (a little dimmer for play in), grey outside, red for SHL-kval
export const rankZone = (r: number) =>
  r <= 6 ? 'var(--text)' : r <= 10 ? 'color-mix(in srgb, var(--text) 62%, transparent)' : r >= 13 ? 'var(--bad)' : 'var(--faint)'
export const zoneBad = (n: number) => n >= 13 ? rankZone(n) : 'inherit'

export const strengthTag = (g: GoalEvent) => g.ps ? 'STRAFF' : g.en ? 'TOM KASSE' : /^PP/.test(g.str || '') ? 'PP' : /^(SH|BP)/.test(g.str || '') ? 'BP' : ''

// Game Score per game: everything a skater does weighed into one number (Dom Luszczyszyn's weights, with one value for all
// assists because SHL doesn't say which were first, and plus/minus for the goals on the ice)
export const gameScore = (p: Skater) => (0.75 * p.g + 0.62 * p.a + 0.075 * p.sog + 0.05 * p.blk + 0.15 * p.pm - 0.075 * p.pim) / Math.max(1, p.gp)
