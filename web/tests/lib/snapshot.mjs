// Freezes the site's data (site/data) and its fonts into fixtures/site.json.gz, which every test reads: a red test then means the code
// changed, not that a game was played. Run it (npm run test:data) only when the data files get a new shape, and then make a new baseline.
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { gzipSync } from 'node:zlib'

const DATA = path.resolve(import.meta.dirname, '../../../site/data'), OUT = path.resolve(import.meta.dirname, '../fixtures/site.json.gz')
const files = {}, fonts = {}
const walk = (dir) => { for (const f of readdirSync(dir)) { const p = path.join(dir, f); if (statSync(p).isDirectory()) walk(p); else files[path.relative(DATA, p).replaceAll('\\', '/')] = readFileSync(p, 'utf8') } }
walk(DATA)

// Google's stylesheet as Chrome gets it, and the files for Latin letters
const href = readFileSync(path.resolve(import.meta.dirname, '../../index.html'), 'utf8').match(/https:\/\/fonts\.googleapis\.com[^"]+/)[0].replaceAll('&amp;', '&')
const css = await (await fetch(href, { headers: { 'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36' } })).text()
const latin = css.split(/(?=\/\* [\w-]+ \*\/)/).filter((b) => /^\/\* latin(-ext)? \*\//.test(b))
fonts.css = latin.join('')
for (const url of new Set(fonts.css.match(/https:\/\/fonts\.gstatic\.com[^)]+/g))) fonts[url] = Buffer.from(await (await fetch(url)).arrayBuffer()).toString('base64')

const core = JSON.parse(files['core.json'])
writeFileSync(OUT, gzipSync(JSON.stringify({ taken: core.updated, files, fonts }), { level: 9 }))
console.log(`${Object.keys(files).length} data files and ${Object.keys(fonts).length - 1} fonts from ${core.updated}: ${Math.round(statSync(OUT).size / 1024)} kB`)
