// Dev server only: a pretend game being played, driven by buttons at the side of the screen.
// Open http://localhost:5173/?testmatch#/match/testmatch
// It answers the live relay's addresses with made-up events, so the site runs the same code as for a real game.
// main.tsx loads this file only while developing; the published site never contains it.
import { useState } from 'react'
import { createRoot } from 'react-dom/client'
import { LIVE_API, refreshLive, type LiveEvent } from '@/data/live'
import type { Core, Game } from '@/lib/types'
import './testMatch.css'

const ID = 'testmatch', KEY = 'shlstats-testmatch'
type Side = 'home' | 'away'
interface State { p: number; sec: number; phase: 'play' | 'pause' | 'ended'; out: Record<Side, boolean>; events: LiveEvent[] }

let core: Core, home = 'DIF', away = 'FHC'
let s: State, past: State[] = []

const pick = <T,>(a: T[]) => a[Math.floor(Math.random() * a.length)]
const rand = (a: number, b: number) => Math.round(a + Math.random() * (b - a))
const clock = (n: number) => `${String(Math.floor(n / 60)).padStart(2, '0')}:${String(n % 60).padStart(2, '0')}`
const other = (x: Side): Side => (x === 'home' ? 'away' : 'home')
const count = (type: string, side: Side) => s.events.filter((e) => e.type === type && e.side === side && (type !== 'so' || e.goal)).length
const lead = () => count('goal', 'home') + count('so', 'home') - count('goal', 'away') - count('so', 'away')
// The shootout only adds one goal, once it is decided
const score = (): [number, number] => {
  const so = s.phase === 'ended' && s.p === 5 ? Math.sign(lead()) : 0
  return [count('goal', 'home') + (so > 0 ? 1 : 0), count('goal', 'away') + (so < 0 ? 1 : 0)]
}
const add = (type: string, side?: Side, more: object = {}) => s.events.push({ type, side, p: s.p, t: clock(s.sec), id: Date.now() + s.events.length, ...more })
const length = () => (s.p === 4 ? 300 : 1200)
const pass = (n: number) => { if (s.p < 5) s.sec = Math.min(length() - 1, s.sec + n) }

const skaters = (side: Side) => lineup(side).map((x) => x.p)
const goalie = (side: Side) => core.lineups[side === 'home' ? home : away].G?.[0]
const both = <T,>(f: (side: Side) => T) => ({ home: f('home'), away: f('away') })
// The lines from each team's latest game
const lineup = (side: Side) => {
  const L = core.lineups[side === 'home' ? home : away]
  return [L.F, L.D].flatMap((x) => Object.entries(x ?? {}).flatMap(([line, ps]) => ps.map((p) => ({ p, line: Number(line) }))))
}
const spot = () => ({ x: rand(40, 170), y: rand(-90, 90) })
const boxed = (side: Side) => s.events.filter((e) => {
  const [m, n] = e.t.split(':').map(Number)
  return e.type === 'penalty' && e.side === side && e.p === s.p && s.sec - (m * 60 + n) < 120
}).length

function shot(type: 'shot' | 'miss' | 'block', side: Side) { pass(rand(10, 45)); add(type, side, { ...spot(), player: pick(skaters(side)).name }) }
function goal(side: Side) {
  pass(rand(10, 45))
  const [who, a1, a2] = [...skaters(side)].sort(() => Math.random() - 0.5)
  const up = boxed(other(side)) - boxed(side), n = Math.random(), [h, a] = score()
  add('goal', side, {
    ...spot(), player: who.name, a1: n > 0.1 ? a1.name : null, a2: n > 0.35 ? a2.name : null,
    str: up > 0 ? 'PP1' : up < 0 ? 'SH1' : 'EQ', en: s.out[other(side)], score: side === 'home' ? [h + 1, a] : [h, a + 1],
  })
}
function penalty(side: Side) { pass(rand(10, 45)); add('penalty', side, { player: pick(skaters(side)).name, desc: '2 min', off: pick(['TRIP', 'HOOK', 'ROUGH', 'HOLD', 'INTRF', 'SLASH']) }) }
function pull(side: Side) { s.out[side] = !s.out[side]; add('gk', side, { player: goalie(side)?.name, in: !s.out[side] }) }

// What the period button does next, by where the game is
function step(): [string, () => void] {
  const name = (p: number) => (p === 4 ? 'förlängning' : p === 5 ? 'straffar' : `period ${p}`)
  if (s.phase === 'pause') return [`Starta ${name(s.p + 1)}`, () => { s.p++; s.sec = 0; s.phase = 'play'; s.out = { home: false, away: false }; add('period', undefined, { started: true }) }]
  const over = s.p >= 3 && lead() !== 0
  return [over ? 'Slutsignal' : `Avsluta ${name(s.p)}`, () => {
    if (s.p < 5 && !(s.p === 4 && over)) s.sec = length()
    s.phase = over ? 'ended' : 'pause'
    add('period', undefined, { finished: true })
  }]
}
function auto() {
  if (s.phase === 'pause') return step()[1]()
  const side: Side = Math.random() < 0.52 ? 'home' : 'away', n = Math.random()
  if (s.p === 5) return lead() ? step()[1]() : add('so', side, { player: pick(skaters(side)).name, goal: n < 0.35 })
  if (s.sec > length() - 50 || (s.p === 4 && lead())) return step()[1]()
  if (n < 0.07) goal(side)
  else if (n < 0.13) penalty(side)
  else shot(n < 0.6 ? 'shot' : n < 0.82 ? 'miss' : 'block', side)
}

const fresh = (): State => ({ p: 1, sec: 0, phase: 'play', out: { home: false, away: false }, events: [{ type: 'period', p: 1, t: '00:00', id: 1, started: true }] })
const save = () => sessionStorage.setItem(KEY, JSON.stringify(s))
function begin() {
  try { s = JSON.parse(sessionStorage.getItem(KEY)!) } catch { /* start afresh */ }
  if (s) return
  s = fresh()
  while (!(s.p === 2 && s.phase === 'play' && s.sec > 500)) auto() // the first visit lands in the middle of a game
}

/* ---------- the relay's answers ---------- */
function game(): Game {
  const now = new Date(), start = new Date(Math.max(now.getTime() - 3600e3, new Date(now).setHours(0, 0, 0, 0)))
  const [hs, as] = score()
  return { id: ID, start: start.toLocaleString('sv-SE', { timeZone: 'Europe/Stockholm' }), home, away, ph: 0.54, arena: 'Testhallen', started: true, hs, as, ...feedState() }
}
const feedState = () => ({ state: s.phase === 'ended' ? 'post-game' : 'live', ot: s.p === 4, so: s.p === 5 })
const relay: Record<string, () => object> = {
  [`game/${ID}`]: () => {
    const [hs, as] = score()
    return { state: { play: 'Ongoing', pause: 'Intermission', ended: 'GameEnded' }[s.phase], p: s.p, t: clock(s.sec), hs, as, arena: 'Testhallen', att: 8094, events: s.events }
  },
  today: () => { const [hs, as] = score(); return { games: [{ id: ID, hs, as, ...feedState() }] } },
  ...(new URLSearchParams(location.search).get('testmatch') === 'enkel' ? {} : {
    [`lineup/${ID}`]: () => ({ ready: true, ...both((side) => [...lineup(side).map(({ p, line }) => ({ name: p.name, num: p.num, pos: p.pos, line })), { name: goalie(side)?.name, pos: 'GK', line: 1 }]) }),
    [`box/${ID}`]: () => both((side) => ({
      gk: [],
      // Ice time and the like follow the clock, so they grow as the game goes on
      box: lineup(side).map(({ p, line }, i) => {
        const min = ((s.p - 1) * 1200 + s.sec) / 60, n = (k: number) => Math.floor(min * ((i * 7 + k * 5) % 11) / 90)
        return { name: p.name, num: p.num, pos: p.pos, line, g: 0, a: 0, sog: 0, pim: 0, ppg: 0, pm: count('goal', side) - count('goal', other(side)) > 0 && line < 3 ? 1 : 0, toi: Math.round(min * 60 * (0.36 - line * 0.04)), hits: n(1), blk: n(2), fow: p.pos === 'CE' ? n(3) + n(4) : 0, fol: p.pos === 'CE' ? n(5) : 0 }
      }),
    })),
  }),
}
const real = window.fetch.bind(window)
window.fetch = async (input, init) => {
  const url = String(input instanceof Request ? input.url : input)
  if (url.startsWith(`${LIVE_API}/`)) {
    const answer = relay[url.slice(LIVE_API.length + 1).split('?')[0]]
    if (answer) return Response.json(answer())
    if (url.includes(ID)) return new Response('{}', { status: 404 })
  }
  const r = await real(input, init)
  if (!/\/core\.json/.test(url)) return r
  core = await r.json()
  home = localStorage.getItem('shlstats-fav')?.replace(/"/g, '') || home
  if (!core.currentTeams.includes(home)) home = 'DIF'
  if (away === home) away = 'DIF'
  begin()
  core.games = [...core.games, game()].sort((a, b) => a.start.localeCompare(b.start))
  // The site asks twice while developing (React's strict mode), but there is only one set of buttons
  if (!document.getElementById('tm')) createRoot(Object.assign(document.body.appendChild(document.createElement('div')), { id: 'tm' })).render(<Buttons />)
  return Response.json(core)
}

/* ---------- the buttons ---------- */
let playing: ReturnType<typeof setInterval> | undefined

// Accent colours to try on the whole site; the choice is remembered in this browser while testing
const COLOURS = { Isblå: '#9bd4ff', Orange: '#ff8f45', Gul: '#ffd23f', Korall: '#ff7a6b', Lila: '#c6b5ff' }
const COLOUR = 'shlstats-test-colour'
const paint = (c: string) => { localStorage.setItem(COLOUR, c); document.documentElement.style.setProperty('--brand', c) }
if (localStorage.getItem(COLOUR)) paint(localStorage.getItem(COLOUR)!)

function Buttons() {
  const [, redraw] = useState(0)
  const [open, setOpen] = useState(false)
  const show = () => { save(); refreshLive(); redraw((n) => n + 1) }
  const act = (f: () => void) => () => { past = [...past.slice(-99), structuredClone(s)]; f(); show() }
  // A finished game is never picked up as live again, so going back from the final whistle needs a reload
  const back = (to: State) => { const ended = s.phase === 'ended'; s = to; show(); if (ended) location.reload() }
  const stop = () => { clearInterval(playing); playing = undefined; redraw((n) => n + 1) }
  const play = () => {
    if (playing) return stop()
    playing = setInterval(() => { if (s.phase === 'ended') stop(); else act(auto)() }, 2000)
    act(auto)()
  }
  const on = s.phase === 'play', so = s.p === 5
  const [label, next] = step()
  const team = (side: Side) => (
    <fieldset disabled={!on}>
      <legend>{side === 'home' ? home : away}</legend>
      {so ? <>
        <button onClick={act(() => add('so', side, { player: pick(skaters(side)).name, goal: true }))}>Straffmål</button>
        <button onClick={act(() => add('so', side, { player: pick(skaters(side)).name, goal: false }))}>Straffmiss</button>
      </> : <>
        <button className="tm-goal" onClick={act(() => goal(side))}>Mål</button>
        <button onClick={act(() => shot('shot', side))}>Skott på mål</button>
        <button onClick={act(() => shot('miss', side))}>Skott utanför</button>
        <button onClick={act(() => shot('block', side))}>Blockerat</button>
        <button onClick={act(() => penalty(side))}>Utvisning</button>
        <button onClick={act(() => pull(side))}>{s.out[side] ? 'Målvakt in' : 'Målvakt ut'}</button>
        <button onClick={act(() => add('timeout', side))}>Timeout</button>
      </>}
    </fieldset>
  )
  return (
    <aside className={`tm ${open ? 'open' : ''}`} aria-label="Testmatch">
      <button className="tm-tab" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? 'Stäng' : 'Test'}</button>
      <div className="tm-box">
        <a href={`#/match/${ID}`}>Testmatch</a>
        <div className="tm-teams">{team('home')}{team('away')}</div>
        <button className="tm-main" disabled={s.phase === 'ended'} onClick={act(next)}>{s.phase === 'ended' ? 'Slut' : label}</button>
        <div className="tm-row">
          <button disabled={!on || so} onClick={act(() => pass(300))}>+5 min</button>
          <button disabled={s.phase === 'ended'} aria-pressed={!!playing} onClick={play}>{playing ? 'Pausa' : 'Spela själv'}</button>
          <button disabled={!past.length} onClick={() => back(past.pop()!)}>Ångra</button>
          <button onClick={() => { stop(); past = []; back(fresh()) }}>Börja om</button>
        </div>
        <div className="tm-colours">
          {Object.entries(COLOURS).map(([name, c]) => <button key={name} title={name} aria-label={name} aria-pressed={(localStorage.getItem(COLOUR) ?? COLOURS.Isblå) === c} style={{ background: c }} onClick={() => { paint(c); redraw((n) => n + 1) }} />)}
        </div>
      </div>
    </aside>
  )
}
