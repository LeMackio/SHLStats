// Every page at every size: it opens without errors, nothing sticks out sideways, no picture is broken, and it looks as in the baseline.
import { expect, open, test } from './lib/site'
import { PAGES } from './lib/pages'

for (const [name, path, fav] of PAGES) {
  test.describe(name, () => {
    if (fav) test.use({ fav })
    test(`${name} opens and looks the same`, async ({ page }) => {
      await open(page, path)
      const found = await page.evaluate(() => ({
        wide: document.documentElement.scrollWidth - innerWidth,
        broken: [...document.images].filter((i) => i.complete && !i.naturalWidth && i.src).map((i) => i.src),
        text: document.querySelector('#app')!.textContent!.trim().length,
        crashed: /Något gick fel|NaN|undefined/.test(document.querySelector('#app')!.textContent!),
      }))
      expect(found.wide, 'sideways overflow in px').toBeLessThanOrEqual(0)
      expect(found.broken).toEqual([])
      expect(found.text).toBeGreaterThan(20)
      expect(found.crashed, 'an error message, NaN or undefined on the page').toBe(false)
      if (!process.env.NO_PICTURES) await expect(page).toHaveScreenshot(`${name}.png`, { fullPage: true })
    })
  })
}
