# SHLstats

Fan site with stats for the Swedish Hockey League, live at https://shlstats.net.

## Working with the owner

- Reply in Swedish.
- Once a change is finished and tested, commit and push it without asking first. The owner doesn't want to click
  through GitHub Desktop.
- Before committing:
  - Run the type check and the build in `web/` (`npx tsc -p tsconfig.app.json --noEmit`, `npm run build`).
    `tsc -p .` checks nothing: the root tsconfig only holds references. Also `npm run i18n`.
  - Check the change in the browser, at desktop width and at phone width (375 px), in both the dark and the light theme.
    Layout changes also at the iPhone Duo's sizes: folded about 466 x 678, unfolded about 626 x 890 upright and
    890 x 626 sideways (estimates; Apple hasn't published CSS sizes). The foldable rules are at the end of brand.css.
    Look at phones on the built site (`npm run build`, `node assemble-site.mjs`, serve `site/`): the build rewrites the CSS, so
    `npm run dev` can look right when the live site doesn't. Never write `-webkit-backdrop-filter`; the build adds it, and a
    hand-written one makes it drop the blur.
  - If data or `fetch-data.mjs` changed, run `node fetch-data.mjs` from the repo root. It must exit with 0.
- A local `node fetch-data.mjs` run also rewrites `history/odds.json`. Discard that with
  `git checkout -- history/odds.json` before committing or pulling. The scheduled GitHub Action owns that file.
- Run `git pull --rebase origin main` before pushing, because the Action commits odds to `main` too.
- After pushing, confirm that the Actions run for the commit succeeded
  (`https://api.github.com/repos/LeMackio/SHLStats/actions/runs`) and that the live site serves the new build.
- Write commit messages in English, as a short summary line followed by bullets explaining what changed and why.

## Principles

- Cut taglines, helper text and secondary labels. If a screen needs them to make sense, fix the layout.
  - Cards have a title and content only: `Panel` has no subtitle prop, and `PageHead` has no tagline.
  - No "Tryck på …" instructions. Show the thing instead, for example by opening the latest goal on a shot map.
  - Definitions of column abbreviations go in the header's `title` tooltip, not in a note under the table.
  - Data lines (a date under a clip, "4 mål" under a player) are content, not helper text.
- Make the decision that improves all three: the user experience, the developer experience, and the experience of an
  agent working in this repo, without breaking anything. Prefer rules that the code enforces, such as a prop that
  doesn't exist, over rules that have to be remembered.

## Design language

- One material: flat slabs. Cards have a large radius (`--soft-radius`) and no border, shadow or rim; surfaces are told
  apart by colour alone (page, card, and smaller slabs inside a card: chips, tiles, game rows, the table-place chip,
  `--tile`). The rim and shadow tokens exist but are set to none, so depth comes back by changing one value.
- The palette is a grey page, light slabs, black and one accent: the followed team's colour, or white when no team is followed
  (black in the light theme, where white would vanish). `--brand` is always that colour, `--mark` is the same on surfaces that
  are dark in both themes, and `--accent` is the same fill but a team page points it at the club colour. The accent never carries text or thin lines on a light card: use
  `--accent-line` for strokes and `--solid` / `--on-solid` for the strongest slab (black on light, white on dark).
- Club colours (`TC` in `lib/teams.ts`) are the exact hex codes in the club's logo, never lightened or darkened: the owner wants the same blue as in the
  crest. Every surface in club colour has the club's main colour (`coverColor`), yellow for Brynäs and Skellefteå too: the owner doesn't want
  black there. Text on club colour is always white, and never gets a box behind it. On a card use `onCard`, and for two teams `pairFills`
  (match header, goals) or `pairColors` (charts): the same colours in both (a navy is raised just enough to show on a dark card).
  Two clubs keep their main colours if they can be told apart, two reds included; otherwise one takes another colour from its logo, never
  grey. Black is only for Brynäs against Skellefteå. `SWAP` holds the pairs the owner decided: Luleå is yellow against Timrå.
  Never put a contour round text or bars: the owner turned it down.
- A crest that would sink into the club colour behind it (Färjestad's, not Djurgården's) gets a thin outline that follows its shape: white, or black on yellow. `rimOf`
  decides from the colour of the crest's edge; a surface in club colour only wraps its badges in `Surface` (`TeamBadge.tsx`).
- A player's page has no header in club colour: the tabs are on top, then the player card on the left, level with the other cards.
  The card stays put when the tab changes (the page's key in `App.tsx` leaves out the tab).
- In the match header the crest, name and place stand in the middle of the club's large outlined crest (`--at` in look.css).
- Headings, names and figures are Space Grotesk in sentence case; other text is Inter. Archivo is only the number on player cards.
- The logo is the owner's artwork as paths in `web/src/lib/logo.ts`; never retype it as text. `Logo.tsx` shows it, `npm run icons` in
  `web/` draws the icons from it (the striped S alone), and `pages.mjs` the site's link preview. The owner chose the
  plain version over a retro one with scan lines.
- "More" is a round arrow in the card's corner (`Panel`'s `more`, `ArrowLink`), never a text link. Its label is required.
- Cards that belong together lie in columns: `Cols` with `Col` (`Layout.tsx`, `.cols` in look.css). The columns end on the same line,
  and the last card in each (or the one with `grow-card`) takes the height that is left, so give it content that can spread out.
  Three columns become two with the third as a row under them, and one on phones. A card in a column adapts to its own width with
  container queries. `Board` packs cards of unknown heights and leaves ragged ends; use it only where that is fine.
- Following a team never changes what a page holds, only what is marked: the team's games come first (`favFirst`), its rows are filled
  with `--brand` or a tint of it, and Hem gets its card. The home page has no calendar: the strip already has every game.
- One player card everywhere (`LeaderCard` in `Leaders.tsx`), which the owner picked from five and calls perfect: the player large on the club
  colour, standing on the line where the grey part with the name and the figures begins. It stands beside top lists and lies down on phones and
  in a panel of its own (`PlayerFeature`: `Hottest`, the three stars), and beside the video in Media. Its rows have fixed heights and the name is one line sized to fit, so a
  long name never changes the card. Text never lies over the photo.
  The photo (`Cutout`) always shows its whole width, so the shoulders are never cut; don't zoom in on the face.
- Player photos must be sharp: `headshots` holds a 100 px and a 960 px one (`bigPhoto` in `fetch-data.mjs`). The owner turned down a square
  panel behind the photo.
- A row that belongs to a player or a team lights up under the mouse and is clickable all over. The followed team's row is a fill, never an edge line.
- The team page is two even rows of three cards. The owner found it cluttered with more: don't repeat there what the league pages show better.
- A match has its tabs: Spelarstatistik shows both teams side by side from 1100 px, one line per player. Händelser (`Events.tsx`) is one list by
  period, goals as slabs in club colour, beside one card with both teams' shooters. The shot map is on one tab only: Översikt, and Händelser on phones. Möten (`Meetings.tsx`, two teams since 1975) is only reached from a match; don't put it in the menu.
- The owner finds big sections "zoomed in": keep charts a third of the page, tables one line per row, and Media's lists small.
- `PageHead` holds the page's title with its controls or key figures beside it. On phones only the controls show.
- From 701 px a rail (`Rail`) on the left, light or dark with the theme, is the only menu: search, the pages and the followed team
  last. The score strip is at the very top, from one edge of the window to the other, so no game is cut off inside the page. The
  row under it holds the logo, the strip's controls (`StripControls`), language and theme. Phones have the bottom menu, and search in the header.
- Page headers in club colour (`RefHero`, the match header) are one flat colour with the crest's outline:
  no gradient, fade or text shadow. Tabs (`RouteTabs`) and toggles are pills in a tray.
- Movement lives in `web/src/motion.css`. It plays once and stops (nothing loops), entrances play on a new page but not
  between tabs (`enteredPage`), and "reduce motion" turns it off. Text that is split up to move (`WeightText`,
  `RollNumber`) has a plain copy for screen readers.
- Page changes go through `lib/pageTransition.ts`: the clicked crest or news photo flies to the new page's header (player
  portraits don't: the owner turned that down). A new
  page with a big header picture gets an entry in `inHeader` / `inLink` there, and in `PAGES` in `App.tsx`.
- On phones a page inside another (`SUB_PAGES`) slides in from the right, and out again on the way back (no flying picture there); the
  menu's pages fade. A sideways swipe opens the tab beside the open one (`lib/swipeTabs.ts`): `RouteTabs` and `PageSwitch` have it,
  a `Seg` that switches a page's view gets `swipe`. Things that use sideways movement themselves need `touch-action` or to scroll.
- Icons (`Icon.tsx`) each have a small movement of their own; a new icon gets one of the `i-` classes.
- A chosen chip, row or option is solid (`--solid`), never outlined. Fields and chips are `--tile` slabs without borders.
- One solid accent pill marks the main action (follow a team, a game's highlights).
- Chips on a dark or club-colour header stay a dark see-through tint, not a slab.
- The phone menu is a glass tray with the current page in a dark pill, in both themes. The pill is placed by CSS from `--at`
  (the item's number), never measured. It is at the bottom on every phone, the iPhone Duo's outer screen too: the owner turned
  down a rail at the side.
- Opened from a phone's home screen the page scrolls in `#root`, not in the document. Use `scroller()` (`lib/scroller.ts`) for the
  scroll position, never `window.scrollY`. Going back lands where you left the page (`restoreSpot`).
- The iPhone Duo's clock and camera can lie along the top or down the right edge (`--strip` in look.css). The page keeps its full
  width; only what is pressed or read at the top of a page moves out of the way.
- Tables that are too wide for a phone get the class `codes` (team codes instead of names, through `TeamName`) and `ph-x` on the
  columns to leave out.
- Phone cards follow the match card (`GameCard`): status chip, team rows (logo, name, place chip, big number), chips.
- The tokens live at the end of `web/src/brand.css` ("Soft surfaces") and what is built from them in `web/src/look.css`;
  use them instead of new borders or shadows.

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

## Screen sizes

- `--page` (width) and `--z` (zoom) at the top of `look.css` fit the page to the window. A bigger monitor gets a wider page, not
  a larger one: the owner's is 2560 x 1440 without scaling, and enlarging everything there felt zoomed in. The page needn't
  fill the window: they want it small, with what matters visible without scrolling ("Computers: less height" at the end of look.css;
  on Hem the whole table shows at once). Charts are drawn at the width
  they get with `<Fit>`, never at a fixed one. Cards that change with their own width use container queries.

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
