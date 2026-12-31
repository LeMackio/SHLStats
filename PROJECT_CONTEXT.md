# Project context

What the site is made of and where things are.

## Pages

| Address | File in `web/src/pages/` | Holds |
| --- | --- | --- |
| `/` | `Hem.tsx` | news, the followed team (or a picker), table, top lists, latest results, hottest player, coming games, playoff line, highlights |
| `/matcher`, `/matcher/<date>` | `Matcher.tsx` | games by day: list with calendar on computers, one day per page on phones |
| `/match/<id>` + `spelare`, `skott`, `moten`, `video`, `uppstallning` | `Match.tsx` | a coming, live or finished game |
| `/tabell`, `/tabell/odds` | `Tabell.tsx` | the table with team stats, attack against defence, special teams; simulated odds |
| `/statistik` | `Statistik.tsx` | top lists for skaters, defenders, goalies and juniors, and all players |
| `/spelare/<id>` + `karriar`, `matchlogg`, `mal` | `Spelare.tsx` | a player |
| `/lag/<code>` + `schema`, `trupp`, `media`, `historik` | `Lag.tsx` | a team |
| `/media` + `dag`, `sasong`, `lag` (the followed team) | `Media.tsx` | goal videos and highlights |
| `/nexus` + `lag`, `duell`, `modellen` | `Nexus.tsx` | advanced stats. Beta: only in the computer menu |
| `/nyheter/<id>` | `Nyheter.tsx` | an article's summary, with a link to it |
| anything else | `NotFound.tsx` | |

Everywhere: the score strip and rail (computers) or bottom menu (phones), search (`/`, Ctrl+K), dark and light theme, Swedish and English, a followed
team, the video dialog, pull to refresh, installing as an app, and push notifications for the followed team's games.

Choices are kept in the visitor's browser: `shlstats-fav`, `-theme`, `-lang`, `-push`, `-gfilter`. There are no accounts and no server of the site's own.

## Layout

- `fetch-data.mjs` downloads everything from shl.se's API and Wikipedia and writes `site/data/*.json`, including the
  team logos (`site/data/logos/`).
  - `cache/` is gitignored locally. GitHub Actions keeps it between runs.
  - On a new machine, the first local run downloads every old season, game and shot once, so it takes a while.
  - A cached game has a version (`v`). Raise it when `fetchGame` gets new fields, and upgrade old ones with as few requests as possible
    (`toUpgrade`). Version 3 has who was on the ice at each goal (`on`), which is what `lines` in `teams.json` counts.
  - shl.se corrects goals, assists and plus/minus after a game: games that don't add up to a player's season total are fetched again (`corrected`).
  - shl.se has no minutes per game for goalies: `web/src/lib/goalies.ts` counts them from who goes in and out of goal (`toi`), for GAA.
  - `site/data/h2h/<A>-<B>.json` has every regular-season meeting between two of today's teams since 1975/76.
  - `absence.mjs` finds out why a player is missing (`out` in `core.json`): the World Juniors squads on Wikipedia, the suspensions on
    shl.se and the clubs' own articles, kept in `cache/absences.json`. An article only counts if it came after the player's own last game, and
    what can't be tied to one player is left out: no reason beats a wrong one. Every text there is a pair, Swedish and English.
- `lib/ask.ts` is what the search box understands: questions in ordinary words in both languages, the rest of a word (Tab), and the
  examples shown before anything is typed. The empty box never lists pages or teams.
- `lib/forecast.ts` is the points forecast on a player's page.
- `web/` is the site itself, built with React, Vite and Arc UI. `npm run dev` there starts the dev server.
- CSS order: legacy `web/src/styles.css`, then `web/src/brand.css` (tokens), `web/src/look.css` (the look, where
  new shared styles go) and `web/src/motion.css` (movement). Arc's CSS
  modules are unlayered.
- affectUI (`npx shadcn add @affectui/<name>-clean` in `web/`) is registered next to Arc. Use the `-clean` names: plain
  `button` and `select` would overwrite the files in `web/src/components/ui/`.
- Every push to `main` deploys through GitHub Actions to GitHub Pages. The same workflow also refreshes the data on a
  schedule.

## Dependencies

- Running: React 19, `motion`, Tailwind 4 and Arc's components copied into `web/src/components/arc/`. Arc items in use: bottom-sheet, button, command-palette,
  dialog, empty-state, input, line-chart, search-field, segmented-control, select, sortable-data-table, switch.
- Tools: Vite, TypeScript, oxlint, Playwright with axe, resvg (icons). Data scripts use Node alone, 22.18 or newer.
- Outside services: shl.se and english.shl.se (data, news, pictures, videos), Wikipedia (history, World Juniors), Google Fonts, Cloudflare (live relay, analytics),
  GitHub Actions and Pages (hosting).

## Languages

- The code is written in Swedish. `web/src/i18n/` has a JSX runtime that translates the text on its way to the page (children,
  `title`, `aria-label`, `label` …), so components need nothing special. English is in `en.ts`: `WORDS`, `PATTERNS` for sentences
  with values in them, and `SAME`.
- Without a choice of their own, visitors in Sweden get Swedish and others English (`lib/country.ts`: the country comes from Cloudflare
  through the live relay's address, else the time zone). Search engines always get Swedish.
- After changing any text, run `npm run i18n` in `web/`. It lists Swedish text without English and must pass.
- Outside JSX use `t()`, or `pick(sv, en)` when the two are built differently. `translate="no"` on an element leaves its text
  alone (news titles). The SHL's news is in English from
  english.shl.se (`newsText` in `lib/news.ts`); the clubs' own news is only in Swedish. Numbers go through `lib/format.ts`, which knows the decimal sign.

## Addresses

- Pages have real addresses (`/lag/DIF`), handled by `lib/router.ts`. Write plain links, `href="/tabell"`, or call `go()`; old
  `/#/…` links still work. URLs of files start with `/`, since pages live at different depths.
- `pages.mjs` writes a file per page with its title, description and preview picture (Google, Messenger, Discord), plus the
  sitemap. A new page or tab goes there too, or its address answers 404 to them. `npm run dev` doesn't show any of this: build,
  run `node assemble-site.mjs` and serve `site/`.

## Media and Nexus

- `web/src/data/edge.ts` reads the shot file: every shot with its place and chance (xG), and `videosOf` for Media.
  `HalfRink` draws the ice.
- The feed's shot places hold as statistics but not goal by goal: some goals are logged by the centre line. Never draw a single goal's place
  (Media had it; the owner had it removed), and leave out goals that aren't `isPlaced` where goals are ranked by distance or chance.
- shl.se publishes no clips of saves, only goals and game highlights. Media's goalie list plays the game's highlights.
- What a coming game means for the season (`g.st`, `lib/stakes.ts`) comes from the same simulated seasons as the odds, split by how the
  game ends (`simulate` in `model.mjs`). `history/odds.json` is what "Oddsen över tid" draws.
- `ShotProfile` on a player's page compares areas of the ice with the league: where a skater shoots, how much a goalie saves.
- Nexus is the deep end: players, teams, a duel between two teams, and the xG model itself (`components/nexus/`).

## Live scores

- The match page builds a live game from the relay's events (`liveDetails` / `liveBox` in `web/src/data/games.ts`), and uses the
  same data after the final whistle until the site's own file for the game exists. `/box/<id>` adds ice time, plus/minus and
  the like; without it those columns are hidden.
- What happens is shown by movement only: in the match header (`useMoments`: a shot makes the club's colour surge, a goal floods
  it) and in the feed (a band in the club's colour sweeps through the new row). The owner turned down a rink that replays
  events and reactions to choose from.
- Where games are shown (TV4 Play) is one constant in `web/src/components/site/Tv.tsx`.
- shl.se sends no CORS headers, so live scores go through a Cloudflare Worker,
  https://shlstats-live.marcuskbroman.workers.dev. Its code is in `live-relay/worker.js`, and the owner pastes it into
  the Cloudflare dashboard themselves.
- The worker's `SITES` allowlist holds shlstats.net, www.shlstats.net, lemackio.github.io and localhost:4323.
- If the domain ever changes, update `SITES` and ask the owner to redeploy the worker. Otherwise live scores silently
  stop working.

## Testing

Playwright drives the installed Chrome against the built site. In `web/`:

| Command | Does |
| --- | --- |
| `npm run test:base` | draws the pictures to compare with from the last commit (or `-- <commit>`). Run it before a change. |
| `npm test` | type checks, builds and runs everything, about three minutes |
| `npx playwright test rules` | one file, against the last build. Add `--project=phone-dark` for one screen. |
| `npx playwright show-report tests/.report` | the failures, with before, after and difference |
| `npm run test:data` | replaces the frozen data with today's `site/data`. Only when the data gets new fields; the ids and figures in the tests may need new values. |

- The data, clock, fonts and pictures are frozen (`tests/fixtures/site.json.gz`), so a difference is always the code's. Photos and crests are stand-ins: look at the
  real ones by hand. Nothing is asked of shl.se, and the live relay is played by the tests.
- Sizes: 1440, 2560, 375 in both themes where it matters, and the iPhone Duo's three.
- `pages.spec.ts` opens every page and tab at every size: errors, failed requests, sideways overflow, broken pictures, and the picture itself. `flows.spec.ts` is
  what visitors do, `rules.spec.ts` and `colors.spec.ts` the owner's corrections, `live.spec.ts` a game being played, `a11y.spec.ts` WCAG A and AA.
- The pictures (`tests/.baseline`) aren't in git: they depend on the computer's text rendering, and `test:base` draws them again in under two minutes.
- `tests/a11y-known.json` holds the faults known at the audit. The numbers may only go down.
- Not covered: Safari and real phones, notifications, the real relay during a real game, and `pages.mjs` (check `site/` by hand).
