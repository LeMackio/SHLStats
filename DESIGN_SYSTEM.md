# Design system

How the site looks and why. What the owner has turned down is in DECISIONS.md.

## Values

All tokens are in `web/src/brand.css` under "Soft surfaces"; use the token, never the value.

| Token | Dark | Light | Used for |
| --- | --- | --- | --- |
| `--bg` | #0c0c0c | #d4d4d4 | the page |
| `--panel` | #1b1b1b | #f0f0f0 | cards, rail |
| `--panel-2` / `--tile` | #272727 | #e4e4e4 / #dedede | slabs inside a card, chips, fields |
| `--line` | #303030 | #d2d2d2 | hairlines in tables |
| `--text`, `--muted`, `--faint` | #f2f2f2, #a6a6a6, #8a8a8a | #0a0a0a, #595959, #6b6b6b | text in three strengths |
| `--good`, `--bad`, `--gold` | #4fb37f, #e8606f, #e3b75a | #1f8a4c, #cf2f3f, #9a6f10 | status and medals only |
| `--solid` / `--on-solid` | text on page colour | the same | chosen things |
| `--brand` | #f2f2f2 or the followed team | #0a0a0a or the followed team | the accent |

- Card radius: `--soft-radius`, 20 px. Pills are 999 px. Shadows and rims are none.
- Card titles: Space Grotesk 600, 18 px. Body and tables: Inter, `--text-sm`. Figures in columns use tabular numerals.
- Durations and easings come from Arc's tokens (`--duration-*`, `--ease-*`), and movement is written in `motion.css`.
- The phone layout starts at 700 px and below. Other widths belong to container queries.

## Shared components

| Need | Use | File in `web/src/components/` |
| --- | --- | --- |
| Card | `Panel` (title, `more`) | `site/Panel.tsx` |
| Page title with controls | `PageHead` | `site/Layout.tsx` |
| Columns that end level | `Cols`, `Col`; `Board` for unknown heights | `site/Layout.tsx` |
| Tabs with an address, view of a page, view of a card | `RouteTabs`, `PageSwitch`, `Seg` | `site/Layout.tsx` |
| Page header in club colour | `RefHero` | `site/Pieces.tsx` |
| Crest, and a surface in club colour | `TeamBadge`, `Surface` | `site/TeamBadge.tsx` |
| Player photo | `Cutout` (whole shoulders), `Photo` (round) | `site/Portrait.tsx` |
| Player card | `LeaderCard`, `PlayerFeature` | `site/Leaders.tsx` |
| Match card and row | `GameCard`, `GameRow` | `site/Games.tsx` |
| Sortable table | `SortableTable` | `site/SortableTable.tsx` |
| Chart at the width it gets | `Fit` | `charts/Fit.tsx` |
| Video | `data-embed`, opened by `VideoDialog` | `site/VideoDialog.tsx` |

## Text and cards

- Cut taglines, helper text and secondary labels. If a screen needs them to make sense, fix the layout.
  - Cards have a title and content only: `Panel` has no subtitle prop, and `PageHead` has no tagline.
  - No "Tryck på …" instructions. Show the thing instead, for example by opening the latest goal on a shot map.
  - Definitions of column abbreviations go in the header's `title` tooltip, not in a note under the table.
  - Data lines (a date under a clip, "4 mål" under a player) are content, not helper text.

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

## Screen sizes

- `--page` (width) and `--z` (zoom) at the top of `look.css` fit the page to the window. A bigger monitor gets a wider page, not
  a larger one: the owner's is 2560 x 1440 without scaling, and enlarging everything there felt zoomed in. The page needn't
  fill the window: they want it small, with what matters visible without scrolling ("Computers: less height" at the end of look.css;
  on Hem the whole table shows at once). Charts are drawn at the width
  they get with `<Fit>`, never at a fixed one. Cards that change with their own width use container queries.
