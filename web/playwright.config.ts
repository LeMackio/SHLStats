import { defineConfig, type PlaywrightTestConfig } from '@playwright/test'

// How the site is tested: see "Testing" in ../PROJECT_CONTEXT.md. The tests run on the built app (npm run build) with frozen data, clock,
// fonts and photos, in the Chrome that is installed. DIST and PORT point at another build (tests/base.mjs uses them).
const port = Number(process.env.PORT || 4324)
const view = (width: number, height: number, theme: 'dark' | 'light', touch = false) =>
  ({ metadata: { theme }, use: { viewport: { width, height }, colorScheme: theme, hasTouch: touch, isMobile: touch } }) as const

const projects: PlaywrightTestConfig['projects'] = [
  { name: 'desktop-dark', ...view(1440, 900, 'dark') },
  { name: 'desktop-light', ...view(1440, 900, 'light') },
  { name: 'wide-dark', ...view(2560, 1440, 'dark') }, // the owner's screen
  { name: 'phone-dark', ...view(375, 812, 'dark', true) },
  { name: 'phone-light', ...view(375, 812, 'light', true) },
  { name: 'duo-folded', ...view(466, 678, 'dark', true) },
  { name: 'duo-open', ...view(626, 890, 'light', true) },
  { name: 'duo-wide', ...view(890, 626, 'dark', true) },
]

export default defineConfig({
  testDir: './tests',
  outputDir: './tests/.out',
  snapshotPathTemplate: '{testDir}/.baseline/{projectName}/{arg}{ext}', // not in git: npm run test:base draws it from the last commit
  fullyParallel: true,
  workers: 8,
  reporter: [['list', { printSteps: false }], ['html', { outputFolder: './tests/.report', open: 'never' }]],
  expect: { timeout: 6000, toHaveScreenshot: { animations: 'disabled', caret: 'hide', scale: 'css', maxDiffPixels: 60 } },
  use: {
    baseURL: `http://localhost:${port}`,
    channel: 'chrome',
    locale: 'sv-SE',
    timezoneId: 'Europe/Stockholm',
    serviceWorkers: 'block',
    contextOptions: { reducedMotion: 'reduce' },
    trace: 'retain-on-failure',
  },
  // Every size gets the pages and their pictures; what doesn't depend on the size runs once, on a computer and on a phone
  projects: projects.map((p) => ({
    ...p,
    testMatch: /desktop-dark/.test(p.name!) ? /.*\.spec\.ts/ : /phone-dark/.test(p.name!) ? /(pages|flows|rules|live)\.spec\.ts/ : /pages\.spec\.ts/,
  })),
  webServer: { command: 'node tests/lib/server.mjs', port, reuseExistingServer: false, env: { PORT: String(port), DIST: process.env.DIST || 'dist' } },
})
