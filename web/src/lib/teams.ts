import type { CSSProperties } from 'react'

// Club colours. Every one is taken from the club's own logo (the hex codes in site/data/logos/<code>.svg) and is used as it is: the
// main colour first, then the logo's others in the order they stand in when the main one can't be seen or is too like the opponent's.
export const TC: Record<string, [string, ...string[]]> = {
  BIF: ['#ffcc00', '#000000'], DIF: ['#0568af', '#e21f26', '#ffec0d'], FBK: ['#008e52', '#e9b646'], FHC: ['#00573f', '#c8102e'],
  HV71: ['#002d59', '#ffd500'], IFB: ['#0b5640', '#ffd000'], LHC: ['#002e5f', '#c8102e'], LHF: ['#d20a11', '#ffcc00'],
  MIF: ['#ba0c2f', '#f3c944'], OHK: ['#d70728', '#9d0e1a'], RBK: ['#007a33', '#f6be00', '#ab2328'], SAIK: ['#fbb906', '#000000'],
  TIK: ['#e33125', '#124a97'], VLH: ['#002f60', '#ec732b'], LIF: ['#00358e'], MODO: ['#d01f2d', '#2c5235'], IKO: ['#e2231a'],
}
const NONE = '#5b6b7e'
export const tColor = (c: string) => (TC[c] || [NONE])[0]

export const hexToRgb = (h: string): [number, number, number] => {
  let s = String(h).replace('#', '')
  if (s.length === 3) s = [...s].map((c) => c + c).join('')
  const n = parseInt(s, 16)
  return [n >> 16 & 255, n >> 8 & 255, n & 255]
}
export const lum = (h: string) => {
  const c = hexToRgb(h).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4 })
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]
}
export const contrast = (a: string, b: string) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05) }
export const mixHex = (a: string, b: string, t: number) =>
  '#' + hexToRgb(a).map((v, i) => Math.round(v + (hexToRgb(b)[i] - v) * t).toString(16).padStart(2, '0')).join('')

// Hue, saturation and lightness (0–1) to and from hex
const toHsl = (hex: string) => {
  const [r, g, b] = hexToRgb(hex).map((v) => v / 255), mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, dd = mx - mn
  const s = dd ? dd / (1 - Math.abs(2 * l - 1)) : 0
  const h = dd === 0 ? 0 : mx === r ? ((g - b) / dd + 6) % 6 : mx === g ? (b - r) / dd + 2 : (r - g) / dd + 4
  return { h, s, l, dd }
}
const fromHsl = (h: number, s: number, l: number) => {
  const C = (1 - Math.abs(2 * l - 1)) * s, X = C * (1 - Math.abs((h % 2) - 1)), m = l - C / 2
  const [R, G, B] = [[C, X, 0], [X, C, 0], [0, C, X], [0, X, C], [X, 0, C], [C, 0, X]][Math.floor(h) % 6]
  return '#' + [R, G, B].map((v) => Math.round(Math.min(1, Math.max(0, v + m)) * 255).toString(16).padStart(2, '0')).join('')
}

// Text on an accent: white, or black where white can't be read (yellow, orange)
export const inkOn = (fill: string) => (contrast(fill, '#ffffff') >= 2.8 ? '#ffffff' : '#0a0a0a')
// A surface with text on it (page and match headers, Media): the text is white for every club, so a yellow club gets the black of its logo there
const BLACK = '#1b1b1b' // the black of the cards: a pure one would vanish on the dark theme's page
const covers = (code: string) => (TC[code] || [NONE]).filter((c) => inkOn(c) === '#ffffff')
export const coverColor = (code: string) => (covers(code)[0] || NONE).replace('#000000', BLACK)
// The crest drawn as outlines on it: a light tint of the club's colour, or the yellow itself on black
export const outlineOf = (code: string) => (inkOn(tColor(code)) === '#ffffff' ? mixHex(tColor(code), '#ffffff', 0.45) : tColor(code))
// The colours of the crests' outer edge that some background here can swallow, read from the logos. A crest gets a thin outline
// only on a colour like its own edge: Färjestad's green on green, but not Djurgården's gold on blue. White, or black on a light colour (yellow).
const EDGE: Record<string, string> = { FBK: '#008e52', FHC: '#00573f', HV71: '#002d59', IFB: '#0d5540', LHC: '#002e5f', SAIK: '#fbb906' }
export const rimOf = (code: string, on: string): '' | 'rim' | 'rim-dark' =>
  !EDGE[code] || colorDist(EDGE[code], on) >= 90 ? '' : inkOn(on) === '#ffffff' ? 'rim' : 'rim-dark'
export const clubCover = (code: string) => ({ '--tc': coverColor(code) }) as CSSProperties

// A yellow half: the crest's outline in it is drawn in black
export const onYellow = (fill: string) => (inkOn(fill) === '#ffffff' ? '' : 'on-yellow')

export const colorDist = (a: string, b: string) => {
  const [r1, g1, b1] = hexToRgb(a), [r2, g2, b2] = hexToRgb(b), rm = (r1 + r2) / 2
  return Math.sqrt((2 + rm / 256) * (r1 - r2) ** 2 + 4 * (g1 - g2) ** 2 + (2 + (255 - rm) / 256) * (b1 - b2) ** 2)
}
// The club colour for charts and marks on a card is the same one as in its headers. Two exceptions, where it couldn't be seen: yellow on a
// light card is the club's black, and a navy on a dark card is raised just enough to show, still the same blue.
const panelColor = () => getComputedStyle(document.documentElement).getPropertyValue('--panel').trim() || '#212934'
const lift = (c: string, on: string) => {
  const { h, s, l } = toHsl(c)
  let x = c
  for (let k = l; k < 0.8 && contrast(x, on) < 2.1; k += 0.01) x = fromHsl(h, s, k)
  return x
}
const shows = (c: string, on: string) => contrast(c, on) >= 1.75
export const onCard = (code: string, on = panelColor()): string => {
  const main = tColor(code)
  return shows(main, on) ? main : inkOn(main) === '#ffffff' ? lift(main, on) : coverColor(code)
}
// The two halves of a match header, where the text is white on both: each club's main colour if they can be told apart (two reds
// can), else another colour from a logo, the away side's first. Black when there is none.
const APART = 55
// Two yellow and black clubs (Brynäs and Skellefteå): one is black and the other yellow, the one whose crest is a yellow shape
const yellowBlack = (code: string) => TC[code]?.[1] === '#000000'
export function pairFills(h: string, a: string): [string, string] {
  if (yellowBlack(h) && yellowBlack(a)) return h === 'SAIK' ? [tColor(h), '#000000'] : ['#000000', tColor(a)]
  const H = covers(h), A = covers(a)
  for (const x of H) for (const y of A) if (colorDist(x, y) >= APART) return [x, y]
  return [H[0] || NONE, '#000000']
}
// The same two colours in charts and bars on a card
export function pairColors(h: string, a: string): [string, string] {
  const on = panelColor(), mark = (code: string, c: string) => (shows(c, on) ? c : c === '#000000' ? (inkOn(tColor(code)) === '#ffffff' ? '#ffffff' : tColor(code)) : lift(c, on))
  if (yellowBlack(h) && yellowBlack(a)) return pairFills(h, a)
  const [x, y] = pairFills(h, a), X = mark(h, x), Y = mark(a, y)
  return [X, colorDist(X, Y) >= APART ? Y : lum(on) < 0.2 ? '#ffffff' : tColor(a)]
}
// The club colour as an accent, with the colour of text on it. on: the surface it must show on (default: the theme's cards)
export function teamAccent(code: string, on?: string) {
  if (!TC[code]) return null
  const accent = onCard(code, on)
  return { accent, ink: inkOn(accent) }
}

// Win-probability pill tint: the accent for the favourite, red for the underdog
export const pillStyle = (p: number) => {
  const hue = p >= 0.5 ? 'var(--accent)' : 'var(--bad)'
  return { background: `color-mix(in srgb, ${hue} ${Math.round(18 + Math.abs(p - 0.5) * 90)}%, transparent)` }
}
