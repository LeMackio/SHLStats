// A game being played, replayed from a finished one (liveRelay in lib/site.ts): the score, the clock and the feed come from the relay.
import { core, expect, open, played, test } from './lib/site'

const ID = played('BIF', 'DIF')
test.use({ liveGame: ID })

test('the match page follows a live game', async ({ page }) => {
  await open(page, `/match/${ID}`)
  const head = page.locator('.mpanel')
  await expect(head).toContainText(/2\d*–1\d*Period 2/)
  await expect(page.locator('#app')).toContainText('Linus Ölund') // the first goal
  await expect(page.locator('#app')).not.toContainText(/NaN|undefined/)
})

test('Hem, Matcher and the table show that the game is on', async ({ page }, { project }) => {
  if (!project.name.startsWith('phone')) {
    await open(page, '/')
    await expect(page.locator(`.strip a[href="/match/${ID}"]`)).toContainText('P2')
  }
  await open(page, `/matcher/${core.games.find((g) => g.id === ID)!.start.slice(0, 10)}`)
  await expect(page.locator('#app')).toContainText(/Period 2|P2|LIVE/)
  await open(page, '/tabell')
  await expect(page.locator('#app table').first()).toBeVisible()
})
