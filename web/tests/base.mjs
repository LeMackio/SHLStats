// Draws the pictures the page tests compare with, from the last commit instead of the working copy: npm run test:base [commit]
// Run it before a change, so every difference that npm test then shows is the change's own.
import { execFileSync } from 'node:child_process'
import { existsSync, mkdtempSync, rmSync, symlinkSync, unlinkSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'

const web = path.resolve(import.meta.dirname, '..'), commit = process.argv[2] || 'HEAD', dist = 'tests/.base-dist'
const dir = mkdtempSync(path.join(os.tmpdir(), 'shlstats-base-')), tmp = path.join(dir, 'repo'), link = path.join(tmp, 'web/node_modules')
const run = (cmd, args, cwd, env = {}) => execFileSync(cmd, args, { cwd, stdio: 'inherit', env: { ...process.env, ...env } })
const node = (script, args, cwd, env) => run(process.execPath, [path.join(web, 'node_modules', script), ...args], cwd, env)
try {
  run('git', ['worktree', 'add', '--quiet', '--detach', tmp, commit], web)
  symlinkSync(path.join(web, 'node_modules'), link, 'junction')
  node('vite/bin/vite.js', ['build', '--logLevel', 'warn', '--emptyOutDir', '--outDir', path.join(web, dist)], path.join(tmp, 'web'))
  rmSync(path.join(web, 'tests/.baseline'), { recursive: true, force: true })
  node('@playwright/test/cli.js', ['test', 'pages.spec.ts', '--update-snapshots=all', '--reporter=line'], web, { DIST: dist, BASELINE: '1' })
} finally {
  if (existsSync(link)) unlinkSync(link) // the link first, so removing the copy can't reach the real node_modules
  run('git', ['worktree', 'remove', '--force', tmp], web)
  rmSync(dir, { recursive: true, force: true })
}
