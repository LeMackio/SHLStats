// Draws the tab and app icons from the logo (src/lib/logo.ts). Run `npm run icons` after changing it, and raise ?v= in
// index.html and manifest.webmanifest so browsers fetch the new ones.
import { writeFileSync } from 'node:fs'
import { Resvg } from '@resvg/resvg-js'
import { LOGO_DARK, markArt } from '../src/lib/logo.ts'

const out = new URL('../public/icons/', import.meta.url)
const PAGE = '#0c0c0c'
// The striped S on its own, `part` of the icon's width; r is the rounding of the plate, null for no plate
const icon = (part, r) => { const size = 207 / part, at = 122.5 - size / 2
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${at} ${at} ${size} ${size}"><rect x="${at}" y="${at}" width="${size}" height="${size}" rx="${size * r}" fill="${PAGE}"/>${markArt(LOGO_DARK)}</svg>` }
const png = (name, svg, w) => writeFileSync(new URL(name, out), new Resvg(svg, { fitTo: { mode: 'width', value: w } }).render().asPng())

const tab = icon(0.78, 0.2)
writeFileSync(new URL('favicon.svg', out), tab)
for (const w of [32, 64]) png(`favicon-${w}.png`, tab, w)
png('apple-touch-icon.png', icon(0.62, 0), 180)
png('icon-192.png', icon(0.66, 0.22), 192)
png('icon-512.png', icon(0.66, 0.22), 512)
png('icon-maskable-512.png', icon(0.54, 0), 512)
