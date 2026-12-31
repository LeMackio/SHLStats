import { pick } from '@/i18n'
import { searchHits, type Hit } from '@/data/searchIndex'
import type { Data } from '@/data/context'
import { dec, fmtDay, fmtTime, normName, oddsTxt, signed, stockholmEpoch, todayStr } from './format'
import { ordinal } from './game'
import { liveTable } from './liveTable'
import { goalieMinGp } from './stats'
import { isFinal, isLive, type Game } from './types'

// The search box understands ordinary words: "djurgårdens nästa match", "luleås skador", "flest mål", "lodin mål". A question is a team
// (or two, or a player) and a word that says what is wanted; both languages work whichever one the site is in.
// To teach it something new: a pattern in WANT, an answer in answers(), and a phrase in teamPhrases or leaguePhrases to complete.

export interface Answer { id: string; path: string; label: string; description: string; team?: string; player?: { id: string; name: string; team: string } }

// What people call the clubs, besides their full name and their code. The first one is used in the examples.
export const CALLED: Record<string, string[]> = {
  BIF: ['Brynäs'], DIF: ['Djurgården'], FBK: ['Färjestad'], FHC: ['Frölunda'], HV71: ['HV71', 'HV'], IFB: ['Björklöven', 'Löven'], LHC: ['Linköping'], LHF: ['Luleå'],
  MIF: ['Malmö', 'Redhawks'], OHK: ['Örebro'], RBK: ['Rögle'], SAIK: ['Skellefteå'], TIK: ['Timrå'], VLH: ['Växjö', 'Lakers'],
}
const called = (c: string) => CALLED[c]?.[0] || c
export const genitive = (c: string) => pick(/s$/i.test(called(c)) ? called(c) : `${called(c)}s`, called(c))

const WANT = {
  next: /\b(nasta|kommande|nar spelar|next|upcoming|when)\b/,
  last: /\b(senaste|forra|sista|resultat|last|latest|results?)\b/,
  today: /\b(idag|i dag|ikvall|i kvall|today|tonight)\b/,
  out: /\b(skad\w*|saknas|franvar\w*|avstang\w*|sjuk\w*|borta|injur\w*|missing|suspen\w*)\b/,
  lineup: /\b(uppstallning\w*|laguppstallning\w*|kedj\w*|backpar\w*|line ?ups?|lines)\b/,
  coach: /\b(tranare\w*|coach\w*)\b/,
  goals: /\b(flest mal|mest mal|skytteliga\w*|malskytt\w*|most goals|goal ?scorers?)\b/,
  assists: /\b(flest assist\w*|mest assist\w*|most assists)\b/,
  points: /\b(poanglig\w*|poangbast\w*|flest poang|mest poang|basta spelare\w*|most points|(top|leading) scorers?|best players?)\b/,
  goalies: /\b(basta malvakt\w*|raddningsprocent|raddprocent|best goalies?|best goaltenders?|save percentage)\b/,
  form: /\b(hetast\w*|form|formen|hottest)\b/,
  odds: /\b(odds|slutspel\w*|chans\w*|prognos\w*|playoffs?|chances?)\b/,
  place: /\b(placering\w*|plats|tabell\w*|ligger|standings?|table|position|place)\b/,
  history: /\b(historia\w*|guld|sm guld|titlar|history|titles|championships?)\b/,
  media: /\b(media|videor?|klipp|hojdpunkter|malvideor|videos?|highlights|clips)\b/,
  games: /\b(match|matcher|matchen|schema\w*|spelschema\w*|spelar|games?|schedule|fixtures?)\b/,
  roster: /\b(trupp\w*|spelare|roster|squad|players)\b/,
}
type Want = keyof typeof WANT
const ORDER = Object.keys(WANT) as Want[]
const plain = (s: string) => normName(s).replace(/['’]/g, '').replace(/[^a-z0-9]+/g, ' ').trim()

// The clubs named in a text, in the order they are named, and the text without them
function teamsIn(text: string, codes: string[], tName: (c: string) => string) {
  const found: { c: string; at: number }[] = []
  let rest = ` ${text} `
  for (const c of codes) {
    const names = [...new Set([tName(c), ...(CALLED[c] || []), c].map(plain))].sort((a, b) => b.length - a.length)
    for (const n of names) {
      const m = rest.match(new RegExp(` ${n}s? `))
      if (!m) continue
      if (!found.some((x) => x.c === c)) found.push({ c, at: text.indexOf(n) })
      rest = rest.replace(m[0], ' ')
    }
  }
  return { teams: found.sort((a, b) => a.at - b.at).map((x) => x.c), rest: rest.trim() }
}

export function answers(q: string, D: Data, index: Hit[]): Answer[] {
  const text = plain(q)
  if (text.length < 2) return []
  const { core, codes, cur, games, tName } = D
  const { teams, rest } = teamsIn(text, codes, tName), [A, B] = teams
  const want = ORDER.find((w) => WANT[w].test(rest)), season = core.seasons[cur]

  const game = (g: Game): Answer => {
    const on = isFinal(g) || isLive(g)
    return {
      id: `g-${g.id}`, path: `/match/${g.id}`, team: g.home === A || g.away !== A ? g.home : A, label: `${called(g.home)} – ${called(g.away)}`,
      description: on ? `${g.hs ?? 0}–${g.as ?? 0}${g.so ? pick(' efter straffar', ' after a shootout') : g.ot ? pick(' efter övertid', ' after overtime') : ''} · ${isLive(g) ? pick('pågår', 'live') : fmtDay(g.start)}` : `${fmtDay(g.start)} ${fmtTime(g.start)}`,
    }
  }
  const has = (g: Game) => (!A || g.home === A || g.away === A) && (!B || g.home === B || g.away === B)
  const next = () => games.filter((g) => !isFinal(g) && has(g)), last = () => games.filter((g) => isFinal(g) && has(g)).reverse()
  const page = (c: string, tab: string, label: string): Answer => ({ id: `p-${c}-${tab}`, path: `/lag/${c}${tab ? `/${tab}` : ''}`, team: c, label, description: tName(c) })
  const top = <T extends { id: string; name: string; team: string }>(rows: T[], v: (p: T) => number, txt: (p: T) => string): Answer[] =>
    rows.filter((p) => !A || p.team === A).sort((a, b) => v(b) - v(a)).slice(0, 5).map((p) => ({ id: `t-${p.id}`, path: `/spelare/${p.id}`, player: p, label: p.name, description: `${txt(p)} · ${p.team}` }))
  const dayGames = (day: string) => games.filter((g) => g.start.startsWith(day)).map(game)

  // Two clubs: their games against each other
  if (B) return [...next().slice(0, 1), ...last().slice(0, 2)].map(game)

  if (want === 'goals') return top(season.skaters, (p) => p.g + p.pts / 1e3, (p) => pick(`${p.g} mål`, `${p.g} goals`))
  if (want === 'assists') return top(season.skaters, (p) => p.a + p.pts / 1e3, (p) => `${p.a} assist${pick('', 's')}`)
  if (want === 'points') return top(season.skaters, (p) => p.pts + p.g / 1e3, (p) => pick(`${p.pts} poäng`, `${p.pts} points`))
  if (want === 'form') return top(season.skaters.filter((p) => core.form?.[p.id]), (p) => core.form![p.id][2], (p) => pick(`${core.form![p.id][0]}+${core.form![p.id][1]} på 5 matcher`, `${core.form![p.id][0]}+${core.form![p.id][1]} in 5 games`))
  if (want === 'goalies') { const min = A ? 1 : goalieMinGp(season.goalies); return top(season.goalies.filter((g) => g.gpi >= min), (g) => g.svp, (g) => `${dec(g.svp, 2)}${pick(' %', '%')}`) }

  if (A) {
    if (want === 'next' || want === 'today') return next().slice(0, 3).map(game)
    if (want === 'last') return last().slice(0, 3).map(game)
    if (want === 'games') return [...next().slice(0, 2).map(game), ...last().slice(0, 1).map(game), page(A, 'schema', pick('Alla matcher', 'All games'))]
    if (want === 'out') {
      const list = (core.rosters[A] || []).filter((p) => core.out?.[p.id]?.r).map((p): Answer => {
        const o = core.out![p.id]
        return { id: `o-${p.id}`, path: `/spelare/${p.id}`, player: { id: p.id, name: p.name, team: A }, label: p.name, description: [o.r, o.t].filter(Boolean).map((x) => pick(...x!)).join(' · ') }
      })
      return list.length ? list : [page(A, 'trupp', pick('Inga kända skador', 'No known injuries'))]
    }
    if (want === 'coach') return (core.coaches?.[A] || []).map((p) => ({ id: `c-${p.id}`, path: `/lag/${A}/trupp`, player: { id: p.id, name: p.name, team: A }, label: p.name, description: p.head ? pick('Huvudtränare', 'Head coach') : pick('Assisterande tränare', 'Assistant coach') }))
    if (want === 'lineup') return [page(A, 'trupp', pick('Uppställning', 'Line-up'))]
    if (want === 'roster') return [page(A, 'trupp', pick('Trupp', 'Roster'))]
    if (want === 'history') return [page(A, 'historia', pick('Historia', 'History'))]
    if (want === 'media') return [page(A, 'media', 'Media')]
    if (want === 'odds' && core.sim[A]) return [{ ...page(A, '', pick(`${oddsTxt(core.sim[A].top10)} chans till slutspel`, `${oddsTxt(core.sim[A].top10)} chance of the playoffs`)), path: '/tabell/odds' }]
    if (want === 'place') { const r = liveTable(core, games).find((x) => x.code === A); return r ? [{ ...page(A, '', pick(`${ordinal(r.rank)} plats, ${r.pts} poäng`, `${ordinal(r.rank)}, ${r.pts} points`)), path: '/tabell' }] : [] }
    // Only the club's name: the club itself comes from the ordinary search, and these under it
    return rest ? [] : [...next().slice(0, 1), ...last().slice(0, 1)].map(game)
  }

  // A player and something about them: "lodin mål", "lodins nästa match"
  const words = rest.split(' '), name = words.filter((w) => !WHAT.test(w) && !ORDER.some((k) => WANT[k].test(w))).join(' ')
  const p = name.length >= 3 && name !== rest ? searchHits(index, name).find((h) => h.type === 'p') : undefined
  if (p) {
    const s = season.skaters.find((x) => x.id === p.id), g = season.goalies.find((x) => x.id === p.id), who = { id: p.id, name: p.name, team: p.team }
    if (want === 'next' || want === 'last') { const l = games.filter((x) => isFinal(x) === (want === 'last') && (x.home === p.team || x.away === p.team)); const x = want === 'last' ? l.pop() : l[0]; return x ? [game(x)] : [] }
    const o = core.out?.[p.id]
    const about = want === 'out' ? (o?.r ? [o.r, o.t].filter(Boolean).map((x) => pick(...x!)).join(' · ') : pick('Ingen känd skada', 'No known injury'))
      : s ? pick(`${s.g} mål, ${s.a} assist, ${s.pts} poäng på ${s.gp} matcher, ${signed(s.pm)}`, `${s.g} goals, ${s.a} assists, ${s.pts} points in ${s.gp} games, ${signed(s.pm)}`)
        : g ? pick(`${dec(g.svp, 2)} % räddat, ${dec(g.gaa, 2)} insläppta per match`, `${dec(g.svp, 2)}% saved, ${dec(g.gaa, 2)} goals against per game`) : ''
    return about ? [{ id: `a-${p.id}`, path: `/spelare/${p.id}`, player: who, label: p.name, description: about }] : []
  }
  if (name) return []

  if (want === 'last') return last().slice(0, 7).map(game)
  if (want === 'next' || want === 'today' || want === 'games') {
    const now = todayStr(), coming = games.find((g) => !isFinal(g) && stockholmEpoch(g.start) > Date.now() - 4 * 36e5)
    return games.some((g) => g.start.startsWith(now)) ? dayGames(now) : coming ? dayGames(coming.start.slice(0, 10)) : []
  }
  if (want === 'out') return codes.filter((c) => (core.rosters[c] || []).some((x) => core.out?.[x.id]?.r)).map((c) => {
    const n = core.rosters[c].filter((x) => core.out?.[x.id]?.r).length
    return page(c, 'trupp', pick(`${n} saknas`, `${n} missing`))
  })
  return []
}
// Words that carry a question without saying what it is about
const WHAT = /^(nar|vem|vad|hur|vilka|vilken|var|ar|har|i|for|mot|det|den|och|till|gor|gjort|spelar|mal|poang|assist|statistik|stats?|skott|istid|match|who|what|how|which|is|are|the|of|in|for|vs|goals?|points?|assists?|many|does|play|game)$/

// ---------- What the box suggests while you type ----------
const teamPhrases = () => pick(
  ['nästa match', 'senaste match', 'skador', 'trupp', 'tränare', 'uppställning', 'matcher', 'placering', 'poängliga', 'flest mål', 'bästa målvakt', 'odds', 'historia', 'videor'],
  ['next game', 'latest game', 'injuries', 'roster', 'coach', 'line-up', 'games', 'standing', 'top scorer', 'most goals', 'best goalie', 'odds', 'history', 'videos'])
const leaguePhrases = () => pick(
  ['flest mål', 'flest poäng', 'flest assist', 'bästa målvakt', 'matcher idag', 'poängliga', 'skador', 'senaste resultat', 'nästa match', 'hetast just nu'],
  ['most goals', 'most points', 'most assists', 'best goalie', 'games today', 'top scorers', 'injuries', 'latest results', 'next game', 'hottest right now'])

// The rest of what is being typed: fill is the whole text (Tab), ghost what is shown after the cursor
export function completion(q: string, D: Data, index: Hit[]): { fill: string; ghost: string } | null {
  const k = normName(q)
  if (k.trim().length < 2 || k.length !== q.length || k !== k.trimStart()) return null
  const ends = (full: string) => (normName(full).startsWith(k) && full.length > q.length ? { fill: full, ghost: full.slice(q.length) } : null)
  // After a club's name: what can be asked about it
  const cut = q.search(/\s\S*$/)
  for (let at = cut; at > 0; at = q.slice(0, at).search(/\s\S*$/)) {
    const head = q.slice(0, at), tail = normName(q.slice(at + 1)), { teams, rest } = teamsIn(plain(head), D.codes, D.tName)
    if (teams.length !== 1 || rest) continue
    const w = teamPhrases().find((x) => normName(x).startsWith(tail) && x.length > tail.length)
    if (w && !D.codes.some((c) => normName(D.tName(c)).startsWith(k))) return { fill: `${head} ${w}`, ghost: w.slice(tail.length) }
  }
  const club = D.codes.flatMap((c) => (CALLED[c] || []).map((n) => ends(genitive(c).startsWith(n) ? genitive(c) : n))).find(Boolean)
  if (club) return club
  const hits = searchHits(index, q).filter((h) => h.type === 'p')
  const from = hits.map((h) => ends(h.name)).find(Boolean) || leaguePhrases().map(ends).find(Boolean)
  if (from) return from
  // A surname: the rest of it, and then the whole name
  for (const h of hits) {
    const i = normName(h.name).indexOf(` ${k}`)
    if (i >= 0) return { fill: h.name, ghost: `${h.name.slice(i + 1 + k.length)} · ${h.name}` }
  }
  return null
}

// Before anything is typed: questions to try, about your own team where there is one
export function examples({ core, codes, cur, fav }: Data): string[] {
  const table = core.standings.map((t) => t.code).filter((c) => codes.includes(c)), mine = fav && codes.includes(fav) ? fav : table[0]
  const [r1, r2, r3] = table.filter((c) => c !== mine)
  const scorer = [...core.seasons[cur].skaters].sort((a, b) => b.pts - a.pts || b.g - a.g)[0]?.name
  return pick(
    [`${genitive(mine)} nästa match`, scorer, `${genitive(r1)} skador`, 'Matcher idag', 'Flest mål', `${called(mine)} mot ${called(r2)}`, 'Bästa målvakt', `${genitive(r3)} tränare`],
    [`${called(mine)} next game`, scorer, `${called(r1)} injuries`, 'Games today', 'Most goals', `${called(mine)} vs ${called(r2)}`, 'Best goalie', `${called(r3)} coach`],
  ).filter(Boolean)
}
