# Progress

What is done lately, what is open and what is known to be wrong. Take away a fault when it is fixed; git has the rest of the history.

## Done lately

- 31 Dec 2026: audit of the whole site, these documents and the browser tests. Nothing on the site was changed.
- 31 Dec 2026: whole shoulders on player cards, clubs in their own yellow, match header, games corrected by shl.se (e77fba8).

## Waiting for the owner

- Small white text on yellow is hard to read (fault 1). White text on club colour is the owner's rule, so it isn't changed without a yes. Black text on the yellow
  clubs' surfaces is the suggestion.
- HockeyAllsvenskan on the site: the owner has asked how it could be combined. Only an idea so far.
- Nexus is still "Beta" and not in the phone menu. Phones reach it only by search or a link.

## Known faults

From the audit on 31 Dec 2026: every page and tab at eight screen settings, the flows, a replayed live game, accessibility, code and dependencies.

### Seen by visitors

1. **White on yellow** (Brynäs, Skellefteå, and Luleå against Timrå): contrast 1.5 where 4.5 is needed. Worst in small text: "Slut/str" and points in the match header,
   the arena on Brynäs' page, the followed team's card on Hem.
2. **"Slut/str" in the match header has a shadow**, though surfaces and text are flat. In the light theme it looks smudged on yellow.
3. **Cut names**: goal scorers and goalies on a match at about 890 px ("Mathia…", "Erik Kä…"), "L. Ekeståhl Jonsson" in the phone's match cards, "Jaret Anderson-Dolan" on Hem at
   1440, "Thomas Berg-Paulsen" in Media on phones, and long team names in the team page's lists at 375.
4. **An empty third** beside two cards at 1440 and up: Tabell's Odds (Poängprognos, Slutplacering) and a team's Matcher.
5. **Uneven columns**: "Skott per spelare" is half empty beside a long list in a match's Händelser.
6. **The score breaks over two lines** in the match report's heading on phones ("3–" and "2").
7. **Bars drawn with a negative width** for a moment now and then (match, odds), before the card knows its width. Only seen in the console.
8. **Coming games ask for a file that doesn't exist yet** when pressed or swiped to: a 404 in the console, no effect on the page.

### Accessibility (axe, WCAG A and AA; counts per page in `web/tests/a11y-known.json`)

- Unchosen options in toggles: 4.0 in the light theme and 4.3 in the dark, where 4.5 is needed. On nearly every page.
- Nexus: a video button without a name, list items with an attribute they can't have, and a rink with buttons inside a button-like element. The same for the chart on Tabell.
- Buttons whose spoken name leaves out the text they show: the language button and column headers.
- Hem: a list with something other than list items in it.

### Code and upkeep

- `styles.css` is 2,582 lines from before the redesign, mostly overridden by the three files after it. Rules there with gradients and shadows no longer show, but
  make changes harder to predict.
- About 250 of Arc's files are never used, and `components/ui/` has three (`button`, `input`, `select`). They aren't in the build. `SegLinks` in `Layout.tsx` looks unused.
- `npm audit --omit=dev`: 18 warnings (2 critical, 6 high, 10 moderate), nearly all through `shadcn`, a command-line tool that is only there for one CSS import. Nothing of it runs on the site.
  `cn` and several Radix packages look unused.
- oxlint gives only warnings. Two are worth a look: a ref read while drawing (`Matcher.tsx`) and state set in an effect (`Pieces.tsx`).
- 63 players have no photo at shl.se and show initials. Not a fault of ours.
- The live relay's code is pasted into Cloudflare by hand, so the copy there can be older than the one here.
- The tests aren't run by GitHub Actions: they compare pictures with the computer they were drawn on.

## Not verified

Safari and real iPhones, the iPhone Duo's real sizes, notifications on a phone, the relay during a real game after 31 Dec, screen readers by ear.
