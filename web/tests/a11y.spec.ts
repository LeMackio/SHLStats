// axe's checks for WCAG A and AA on every kind of page. a11y-known.json holds how many elements
// failed each check on each page at the audit (../../PROGRESS.md). The numbers may only go down: lower them when something is fixed.
import AxeBuilder from '@axe-core/playwright'
import { expect, open, test } from './lib/site'
import known from './a11y-known.json' with { type: 'json' }
import { PAGES } from './lib/pages'

const KNOWN: Record<string, Record<string, number>> = known

for (const [name, path, fav] of PAGES.filter(([n]) => /^(hem|hem-follow|matcher|tabell|odds|statistik|media|nexus|nexus-duell|lag|lag-gul|lag-trupp|lag-historia|match|match-spelare|match-handelser|kommande|spelare|malvakt|nyhet)$/.test(n))) {
  for (const theme of ['dark', 'light'] as const) {
    test.describe(`${name} ${theme}`, () => {
      test.use({ colorScheme: theme, ...(fav ? { fav } : {}) })
      test(`${name} in the ${theme} theme has no new accessibility faults`, async ({ page }) => {
        await open(page, path)
        const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()
        const found = violations.filter((v) => v.nodes.length > (KNOWN[v.id]?.[name] ?? 0))
        expect(found.map((v) => `${v.id} (${v.impact}), ${v.nodes.length} elements, ${KNOWN[v.id]?.[name] ?? 0} known: ${v.nodes.slice(0, 5).map((n) => n.target).join(' | ')}`)).toEqual([])
      })
    })
  }
}
