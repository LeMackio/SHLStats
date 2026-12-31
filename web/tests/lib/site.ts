// What every spec imports instead of @playwright/test: a page with the frozen world around it, which fails its test on script errors,
// console errors, missing files and requests nobody expected.
import { test as base, expect, type Page } from '@playwright/test'
import { Resvg } from '@resvg/resvg-js'
import { data, snapshot } from './snapshot-read.mjs'

export { expect, data }

export interface Game { id: string; start: string; home: string; away: string; hs: number; as: number; state: string }
interface Core { updated: string; games: Game[]; headshots: Record<string, [string, string]>; currentTeams: string[]; standings: { code: string }[] }
export const core = data('core.json') as Core
export const played = (h: string, a: string) => core.games.findLast((g) => g.home === h && g.away === a && g.state === 'post-game')!.id
export const upcoming = core.games.find((g) => g.state === 'pre-game')!

const png = (svg: string) => Buffer.from(new Resvg(svg).render().asPng())
// Stands in for every player's photo: like the real ones it is cut at both arms, so a card that crops the shoulders shows
const PORTRAIT = png('<svg xmlns="http://www.w3.org/2000/svg" width="480" height="576"><path d="M0 576V470C60 430 150 420 175 395V330H305V395C330 420 420 430 480 470V576Z" fill="#6b7a90"/><ellipse cx="240" cy="215" rx="112" ry="150" fill="#d9b99b"/></svg>')
const PICTURE = png('<svg xmlns="http://www.w3.org/2000/svg" width="640" height="360"><rect width="640" height="360" fill="#5d6673"/><circle cx="320" cy="180" r="90" fill="#7c8796"/></svg>')
const portraits = new Set(Object.values(core.headshots).flat())
// Known fault (PROGRESS.md): pressing or swiping to a coming game asks for its file, which doesn't exist until it is played
const coming = new Set(core.games.filter((g) => g.state !== 'post-game').map((g) => `/data/games/${g.id}.json`))
const known = (url: string) => coming.has(new URL(url, 'http://localhost').pathname)
// Known fault: a chart drawn before its card has a width asks for a bar of negative width now and then, and is redrawn at once
const redrawn = (text: string) => /<rect> attribute width: A negative value/.test(text)
const CORS = { 'access-control-allow-origin': '*' }

interface World {
  fav: string | null
  lang: 'sv' | 'en'
  now: string // the frozen moment
  liveGame: string | null // a finished game replayed as if its second period had just ended
}
type Relay = (path: string) => unknown

export const test = base.extend<World & { problems: string[] }>({
  fav: [null, { option: true }],
  lang: ['sv', { option: true }],
  now: [core.updated, { option: true }],
  liveGame: [null, { option: true }],
  // eslint-disable-next-line no-empty-pattern -- Playwright wants the braces
  problems: async ({}, give) => { await give([]) },
  page: async ({ page, fav, lang, now, liveGame, problems }, give, info) => {
    const game = liveGame ? core.games.find((g) => g.id === liveGame)! : null
    const relay = game ? liveRelay(game) : quietRelay
    await page.clock.setFixedTime(new Date(game ? Date.parse(`${game.start.replace(' ', 'T')}+01:00`) + 90 * 60e3 : now))
    await page.addInitScript(([fav, lang]) => {
      if (sessionStorage.getItem('test-ready')) return // a reload keeps what the test chose
      sessionStorage.setItem('test-ready', '1')
      localStorage.setItem('shlstats-lang', lang!)
      if (fav) localStorage.setItem('shlstats-fav', fav)
    }, [fav, lang] as const)

    await page.route('**/*', async (route) => {
      const url = route.request().url(), u = new URL(url)
      if (u.protocol === 'data:' || u.protocol === 'blob:') return route.continue()
      if (u.hostname === 'localhost' && u.port === '8787') {
        const body = relay(u.pathname)
        return route.fulfill({ status: 200, headers: CORS, ...(typeof body === 'string' ? { body } : { json: body }) })
      }
      if (u.hostname === 'localhost') {
        if (game && u.pathname === '/data/core.json') return route.fulfill({ json: { ...core, games: core.games.map((g) => (g.id === game.id ? { ...g, state: 'ongoing', hs: null, as: null } : g)) } })
        return route.continue()
      }
      if (u.hostname === 'fonts.googleapis.com') return route.fulfill({ contentType: 'text/css', headers: CORS, body: snapshot.fonts.css })
      if (snapshot.fonts[url]) return route.fulfill({ contentType: 'font/woff2', headers: CORS, body: Buffer.from(snapshot.fonts[url], 'base64') })
      if (portraits.has(url)) return route.fulfill({ contentType: 'image/png', headers: CORS, body: PORTRAIT })
      if (route.request().resourceType() === 'image') return route.fulfill({ contentType: 'image/png', headers: CORS, body: PICTURE })
      if (route.request().resourceType() === 'document') return route.fulfill({ contentType: 'text/html', body: '<!doctype html><title>video</title>' })
      problems.push(`unexpected request: ${url}`)
      return route.abort()
    })
    page.on('pageerror', (e) => problems.push(`script error: ${e.message}`))
    page.on('console', (m) => { if (m.type() === 'error' && !redrawn(m.text()) && !known(m.location().url)) problems.push(`console: ${m.text()} ${m.location().url}`) })
    page.on('response', (r) => { if (r.status() >= 400 && !known(r.url())) problems.push(`${r.status()}: ${r.url()}`) })

    await give(page)
    if (info.status === info.expectedStatus && !process.env.BASELINE) expect(problems, 'errors while the page was open').toEqual([])
  },
})

// Opens an address and waits until it has settled: fonts, data and pictures in place, no skeletons, nothing moving
export async function open(page: Page, path: string) {
  await page.goto(path)
  await settled(page)
}
export async function settled(page: Page) {
  await page.waitForLoadState('networkidle')
  await page.waitForFunction(() => {
    // The score strip holds every game of the season: only the crests on screen load there. Everything else is fetched now, so a
    // picture of the whole page has it
    const pictures = [...document.images].filter((i) => !i.closest('.strip'))
    for (const i of pictures) i.loading = 'eager'
    return document.fonts.status === 'loaded' && !document.querySelector('[class*="skel"]') && pictures.every((i) => i.complete)
  }, null, { timeout: 12_000 })
}

const quietRelay: Relay = (p) => (p.endsWith('/trace') ? 'loc=SE\n' : p.startsWith('/today') ? { games: [] } : p.startsWith('/lineup') ? { ready: false, home: [], away: [] } : {})

// What the relay would have answered in the pause after the second period of a game that has been played
function liveRelay(game: Game): Relay {
  type Ev = { type: string; p: number; t: string; [k: string]: unknown }
  type Person = { name: string } | null
  const d = data(`games/${game.id}.json`) as { goals: (Ev & { scorer: Person; a1: Person; a2: Person; team: string })[]; pens: (Ev & { player: Person; team: string })[]; ev: Ev[]; box: unknown; arena: string; att: number } & Record<string, unknown>
  const events: Ev[] = [
    ...d.ev,
    ...d.goals.map((g) => ({ ...g, type: 'goal', side: g.team, player: g.scorer?.name, a1: g.a1?.name, a2: g.a2?.name })),
    ...d.pens.map((p) => ({ ...p, type: 'penalty', side: p.team, player: p.player?.name })),
  ].filter((e) => e.p <= 2)
  const last = d.goals.filter((g) => g.p <= 2).at(-1)?.score as [number, number] | undefined, [hs, as] = last ?? [0, 0]
  return (p) => (p.startsWith('/today') ? { games: [{ id: game.id, state: 'ongoing', hs, as, ot: false, so: false }] }
    : p.startsWith('/game/') ? { state: 'Ongoing', p: 2, t: '19:40', hs, as, arena: d.arena, att: d.att, events }
      : p.startsWith('/box/') ? { home: { box: [], gk: [] }, away: { box: [], gk: [] } } : quietRelay(p))
}
