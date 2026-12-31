// What the owner has corrected before. Each test is one of the rules in ../../DECISIONS.md, so it can't come back unnoticed.
import { expect, open, played, test } from './lib/site'

const LODIN = 'qUy-2KFsIg5EU'
const rgb = (hex: string) => `rgb(${[1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(', ')})`

test('player cards show the whole width of the photo, so no shoulders are cut', async ({ page }) => {
  for (const path of ['/statistik', '/media', `/spelare/${LODIN}`, '/lag/DIF', `/match/${played('BIF', 'DIF')}`]) {
    await open(page, path)
    const cards = await page.locator('[class*="_cut_"] img').evaluateAll((all) => all.filter((i) => i.getBoundingClientRect().width).map((i) => {
      const a = i.getBoundingClientRect(), b = i.closest('[class*="_stage_"]')!.getBoundingClientRect()
      return { left: Math.round(a.left - b.left), right: Math.round(a.right - b.right), ratio: a.height / a.width, below: Math.round(a.bottom - b.bottom) }
    }))
    expect(cards.length, path).toBeGreaterThan(0)
    for (const c of cards) {
      expect(Math.abs(c.left) + Math.abs(c.right), `${path}: the photo's sides against the card's`).toBeLessThanOrEqual(2)
      expect(c.ratio).toBeCloseTo(1.2, 1) // never squeezed
      expect(c.below, `${path}: a gap under the player`).toBeGreaterThanOrEqual(-1)
    }
  }
})

test('the player card stays when the tab changes', async ({ page }) => {
  await open(page, `/spelare/${LODIN}`)
  await page.locator('[class*="_cut_"] img').evaluate((i) => { (window as unknown as { kept: Element }).kept = i })
  const tabs = page.locator('#app .tabs a')
  for (let i = 1; i < await tabs.count(); i++) {
    await tabs.nth(i).click()
    expect(await page.evaluate(() => document.querySelector('[class*="_cut_"] img') === (window as unknown as { kept: Element }).kept)).toBe(true)
  }
})

test('match header: crest and name stand in the middle of the large outlined crest, and are not see-through', async ({ page }) => {
  await open(page, `/match/${played('BIF', 'DIF')}`)
  const sides = await page.evaluate(() => ['home', 'away'].map((side, i) => {
    const mid = (e: Element) => { const r = e.getBoundingClientRect(); return r.left + r.width / 2 }
    const team = document.querySelectorAll('.mpanel .mteam')[i], crest = team.querySelector('.tb')!
    return { outline: mid(document.querySelector(`.mbg-${side} .ref-mark-svg`)!), crest: mid(crest), name: mid(team.querySelector('b')!), opacity: getComputedStyle(crest).opacity, size: crest.getBoundingClientRect().height }
  }))
  for (const s of sides) {
    expect(Math.abs(s.crest - s.outline)).toBeLessThan(2)
    expect(Math.abs(s.name - s.outline)).toBeLessThan(2)
    expect(s.opacity).toBe('1')
    expect(s.size).toBeGreaterThan(50)
  }
})

test("match header: neither club's colour reaches under the other's half", async ({ page }) => {
  await open(page, `/match/${played('BIF', 'DIF')}`)
  const { PNG } = await import('./lib/pixels'), box = (await page.locator('.mpanel .band').boundingBox())!
  const shot = PNG(await page.screenshot({ clip: box, scale: 'css' }))
  for (const y of [shot.height - 1, shot.height - 2, shot.height - 3]) {
    expect(shot.at(Math.round(shot.width * 0.32), y), `row ${y} of the home half`).toEqual([255, 204, 0])
    expect(shot.at(Math.round(shot.width * 0.66), y), `row ${y} of the away half`).toEqual([5, 104, 175])
  }
})

test('Brynäs is yellow on its page, on Hem and in its games', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('shlstats-fav', 'BIF'))
  const fill = (sel: string) => page.locator(sel).first().evaluate((e) => getComputedStyle(e).backgroundColor)
  await open(page, '/lag/BIF')
  expect(await fill('#app .ref')).toBe(rgb('#ffcc00'))
  await open(page, `/match/${played('BIF', 'DIF')}`)
  expect(await fill('.mbg-home')).toBe(rgb('#ffcc00'))
  expect(await page.locator('.mteam b').first().evaluate((e) => [getComputedStyle(e).color, getComputedStyle(e).textShadow])).toEqual(['rgb(255, 255, 255)', 'none'])
})

test('flat surfaces: no card has a shadow, a gradient or a border that shows', async ({ page }) => {
  for (const path of ['/', '/statistik', '/tabell', '/lag/DIF', `/match/${played('BIF', 'DIF')}`]) {
    await open(page, path)
    const raised = await page.locator('#app .panel, #app .gcard, #app .ref, #app .mpanel').evaluateAll((all) => all.filter((e) => {
      const s = getComputedStyle(e), clear = /^$|none|rgba\(0, 0, 0, 0\) 0px 0px 0px 0px/
      return !s.boxShadow.split(/, (?=rgb)/).every((x) => clear.test(x)) || s.backgroundImage.includes('gradient') || (parseFloat(s.borderTopWidth) > 0 && !/, 0\)$|transparent/.test(s.borderTopColor))
    }).map((e) => e.className))
    expect(raised, path).toEqual([])
  }
})

test('nothing moves for visitors who have asked for less motion', async ({ page }) => {
  await open(page, `/match/${played('BIF', 'DIF')}`)
  expect(await page.evaluate(() => document.getAnimations().filter((a) => a.playState === 'running' && Number(a.effect?.getComputedTiming().duration) > 50).length)).toBe(0)
})

test('phones: no sideways scrolling in the standings, and the menu is at the bottom', async ({ page }, { project }) => {
  test.skip(!project.name.startsWith('phone'), 'phones only')
  await open(page, '/tabell')
  expect(await page.locator('#app table').first().evaluate((t) => t.parentElement!.scrollWidth - t.parentElement!.clientWidth)).toBeLessThanOrEqual(0)
  const nav = (await page.locator('.bottom-nav').boundingBox())!
  expect(nav.y + nav.height).toBeGreaterThan(740)
  expect(nav.width).toBeGreaterThan(nav.height * 3)
})
