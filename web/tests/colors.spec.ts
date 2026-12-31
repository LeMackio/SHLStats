// The rules for two clubs' colours, for every pair of today's teams (lib/teams.ts). No browser.
import { expect, test } from '@playwright/test'
import { colorDist, pairFills, TC } from '../src/lib/teams.ts'
import { data } from './lib/snapshot-read.mjs'

const codes = (data('core.json') as { currentTeams: string[] }).currentTeams

test('black is only used between Brynäs and Skellefteå, and every colour is from the logo', () => {
  for (const h of codes) for (const a of codes) if (h !== a) {
    const [x, y] = pairFills(h, a), pair = `${h}-${a}`
    expect(TC[h], pair).toContain(x)
    expect(TC[a], pair).toContain(y)
    expect(colorDist(x, y), `${pair}: ${x} and ${y} are too alike`).toBeGreaterThan(50)
    expect([x, y].includes('#000000'), pair).toBe([h, a].sort().join() === 'BIF,SAIK')
  }
})

test('the pairs the owner has decided', () => {
  expect(pairFills('TIK', 'LHF')).toEqual(['#e33125', '#ffcc00'])
  expect(pairFills('LHF', 'TIK')).toEqual(['#ffcc00', '#e33125'])
  expect(pairFills('LHF', 'MIF')).toEqual(['#d20a11', '#ba0c2f']) // two reds that can be told apart
  expect(pairFills('BIF', 'SAIK')).toEqual(['#000000', '#fbb906'])
  expect(pairFills('BIF', 'DIF')).toEqual(['#ffcc00', '#0568af'])
})
