// Serves the built app (web/dist, or the folder in DIST) with the frozen data. Every address without a file is the app, as on the site.
import { existsSync, readFileSync, statSync } from 'node:fs'
import http from 'node:http'
import path from 'node:path'
import { snapshot } from './snapshot-read.mjs'

const DIST = path.resolve(import.meta.dirname, '../..', process.env.DIST || 'dist')
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json' }

http.createServer((req, res) => {
  const p = decodeURIComponent(new URL(req.url, 'http://x').pathname)
  if (p.startsWith('/data/')) {
    const body = snapshot.files[p.slice(6)]
    res.writeHead(body == null ? 404 : 200, { 'content-type': TYPES[path.extname(p)] || 'text/plain' }).end(body)
    return
  }
  let file = path.join(DIST, p)
  if (!file.startsWith(DIST) || !existsSync(file) || statSync(file).isDirectory()) file = path.join(DIST, 'index.html')
  res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream' }).end(readFileSync(file))
}).listen(Number(process.env.PORT || 4324))
