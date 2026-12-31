// What visitors do: the menus, search, settings, tabs, sorting and videos. Runs on a computer and on a phone.
import { core, expect, open, played, settled, test } from './lib/site'

const LODIN = 'qUy-2KFsIg5EU'
const phone = (name: string) => name.startsWith('phone')

test('the menu opens every page and marks it', async ({ page }, { project }) => {
  await open(page, '/')
  const menu = page.getByRole('navigation', { name: phone(project.name) ? 'Meny' : 'Sidor' })
  for (const [label, path] of [['Matcher', '/matcher'], ['Statistik', '/statistik'], ['Tabell', '/tabell'], ['Media', '/media'], ['Hem', '/']]) {
    await menu.getByRole('link', { name: label }).click()
    await expect(page).toHaveURL(path)
    await expect(menu.getByRole('link', { name: label })).toHaveAttribute('aria-current', 'page')
    await expect.poll(() => page.locator('#app').innerText().then((t) => t.length)).toBeGreaterThan(200)
  }
})

test('search finds a player, completes a word with Tab and answers a question', async ({ page }) => {
  await open(page, '/')
  await page.keyboard.press('/')
  const box = page.getByRole('dialog').getByRole('combobox')
  await box.fill('viktor lod')
  await expect(page.getByRole('option', { name: /Viktor Lodin/ }).first()).toBeVisible()
  await page.keyboard.press('Tab')
  await expect(box).toHaveValue(/viktor lodin/i)
  await box.fill('djurgårdens nästa match')
  const first = page.getByRole('option').first()
  await expect(first).toContainText(/Djurgården/)
  await first.click()
  await expect(page).toHaveURL(/\/match\//)
  await page.keyboard.press('Control+k')
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toHaveCount(0)
})

test('theme, language and followed team are kept after a reload', async ({ page }, { project }) => {
  await open(page, '/')
  const html = page.locator('html')
  if (phone(project.name)) {
    await page.getByRole('button', { name: 'Inställningar' }).click()
    const sheet = page.getByRole('dialog')
    await sheet.getByText('Ljust', { exact: true }).click()
    await sheet.getByRole('radio', { name: 'Brynäs IF' }).click()
    await sheet.getByText('English', { exact: true }).click()
  } else {
    await page.getByRole('button', { name: 'Färgtema' }).click()
    await page.getByRole('group', { name: 'Färgtema' }).getByRole('button', { pressed: false }).click()
    await page.getByRole('button', { name: 'English' }).click()
  }
  await expect(html).toHaveAttribute('data-theme', 'light')
  await expect(html).toHaveAttribute('lang', 'en')
  await page.reload()
  await settled(page)
  await expect(html).toHaveAttribute('data-theme', 'light')
  await expect(html).toHaveAttribute('lang', 'en')
  await expect(page.locator('#app')).toContainText('Match Report')
  if (phone(project.name)) expect(await page.evaluate(() => localStorage.getItem('shlstats-fav'))).toBe('BIF')
})

test('following a team from its page', async ({ page }) => {
  await open(page, '/lag/BIF')
  await page.getByRole('button', { name: /Följ/ }).first().click()
  await expect(page.getByRole('button', { name: /Följer/ }).first()).toBeVisible()
  expect(await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--brand').trim())).toBe('#ffcc00')
  await open(page, '/')
  await expect(page.locator('#app')).toContainText('Brynäs IF')
})

test('going back returns to the same place on the page', async ({ page }) => {
  await open(page, '/tabell')
  await page.evaluate(() => scrollTo(0, 500))
  const at = await page.evaluate(() => scrollY)
  expect(at).toBeGreaterThan(100)
  await page.evaluate(() => (document.querySelector('#app a[href^="/lag/"]') as HTMLElement).click())
  await expect(page).toHaveURL(/\/lag\//)
  await settled(page)
  expect(await page.evaluate(() => scrollY)).toBe(0)
  await page.goBack()
  await expect(page).toHaveURL(/\/tabell/)
  await expect.poll(() => page.evaluate(() => scrollY)).toBe(at)
})

test('the tabs of a game, a team and the table each show their own content', async ({ page }) => {
  for (const path of [`/match/${played('BIF', 'DIF')}`, '/lag/DIF', '/tabell']) {
    await open(page, path)
    const tabs = page.locator('#app .tabs a, #app .page-switch [role="radio"], #app .page-switch button'), seen = new Set<string>()
    for (let i = 0; i < await tabs.count(); i++) {
      await tabs.nth(i).click()
      await settled(page)
      const text = (await page.locator('#app').innerText()).trim()
      expect(seen.has(text), `tab ${i} of ${path} shows the same as another tab`).toBe(false)
      seen.add(text)
    }
    expect(seen.size).toBeGreaterThan(1)
  }
})

test('a table sorts by the column that is pressed', async ({ page }) => {
  await open(page, '/tabell/odds')
  const header = page.locator('#app th[data-key="gold"]').first()
  await header.getByRole('button').click()
  await expect(header).toHaveAttribute('aria-sort', /ending/)
})

test('a goal opens its video and closing stops it', async ({ page }) => {
  await open(page, `/match/${played('BIF', 'DIF')}/video`)
  await page.locator('#app [data-embed]').first().click()
  await expect(page.getByRole('dialog').locator('iframe')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.locator('iframe')).toHaveCount(0)
})

test('pointing at a player in a top list moves the player card there', async ({ page }, { project }) => {
  test.skip(phone(project.name), 'needs a mouse')
  await open(page, '/statistik')
  const card = page.locator('#lb-sk section').first(), rows = page.locator('#lb-sk ol li')
  const before = await card.innerText()
  await rows.nth(3).hover()
  await expect.poll(() => card.innerText()).not.toBe(before)
})

test('phones: a sideways swipe opens the next tab, and Matcher changes day', async ({ page }, { project }) => {
  test.skip(!phone(project.name), 'phones only')
  await open(page, '/lag/DIF')
  const cdp = await page.context().newCDPSession(page)
  const swipe = async () => {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 320, y: 560 }] })
    for (let x = 300; x >= 60; x -= 24) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: 560 }] })
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  }
  await swipe()
  await expect(page).toHaveURL('/lag/DIF/schema')
  await open(page, '/matcher')
  const day = page.locator('#app a[aria-current], #app [aria-selected="true"], #app a.on').first(), was = await day.innerText()
  await swipe()
  await expect.poll(() => day.innerText()).not.toBe(was)
})

test('old addresses still work', async ({ page }) => {
  await page.goto(`/#/spelare/${LODIN}/karriar`)
  await expect(page).toHaveURL(`/spelare/${LODIN}/karriar`)
  await open(page, '/avancerat')
  await expect(page.locator('#app .panel').first()).toBeVisible()
})

test('english: no page holds Swedish words the dictionary should have caught', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('shlstats-lang', 'en'))
  for (const path of ['/', '/statistik', '/tabell', '/tabell/odds', '/lag/DIF', `/spelare/${LODIN}`, `/match/${played('BIF', 'DIF')}`, `/match/${core.games.find((g) => g.state === 'pre-game')!.id}`]) {
    await open(page, path)
    const text = await page.evaluate(() => { const a = document.querySelector('#app')!.cloneNode(true) as Element; a.querySelectorAll('[translate="no"]').forEach((e) => e.remove()); return a.textContent! })
    expect(text.match(/\b(matcher|poäng|mål|spelare|placering|senaste|kommande|säsong|hemma|borta)\b/gi) ?? [], path).toEqual([])
  }
})
