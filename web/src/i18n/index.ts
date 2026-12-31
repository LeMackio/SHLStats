import { useSyncExternalStore } from 'react'
import { isAbroad } from '@/lib/country'

// The site's two languages. All text in the code is Swedish; en.ts holds the English for it, looked up by the Swedish text.
//
// Text in JSX needs nothing: our JSX runtime (jsx-runtime.ts) translates every string that reaches an element, and its title,
// aria-label, alt and placeholder. Only text that never passes through JSX (document.title, a sentence built up in pieces)
// calls t(). `npm run i18n` lists Swedish text that has no English yet.

export type Lang = 'sv' | 'en'
const KEY = 'shlstats-lang'
const saved = () => { try { return localStorage.getItem(KEY) } catch { return null } }

let lang: Lang = saved() === 'en' ? 'en' : 'sv'
let words = new Map<string, string>()
let patterns: [RegExp, string][] = []
let cache = new Map<string, string>()
const subs = new Set<() => void>()

export const isEn = () => lang === 'en'
export const locale = () => (lang === 'en' ? 'en-GB' : 'sv-SE')
// Two versions of a sentence whose word order differs too much for the dictionary
export const pick = <T,>(sv: T, en: T): T => (lang === 'en' ? en : sv)

// The English file is only downloaded when it is used
async function load() {
  if (words.size) return
  const { WORDS, PATTERNS } = await import('./en')
  words = new Map(Object.entries(WORDS))
  // "Visa alla {n}" becomes a pattern; {a} takes any text, which is itself translated, {n} only numbers
  patterns = Object.entries(PATTERNS).map(([sv, en]) => [new RegExp(`^${sv.replace(/[.*+?^$()|[\]\\]/g, '\\$&').replace(/\{(\w+)\}/g, '(?<$1>.+?)').replace(/\(\?<(n\d?)>\.\+\?\)/g, '(?<$1>[\\d.,:/+−– -]+)')}$`), en])
}
// The language you chose, or else Swedish in Sweden and English in other countries
export async function startLang() {
  if (!saved() && await isAbroad()) lang = 'en'
  if (lang === 'en') await load().catch(() => { lang = 'sv' })
  document.documentElement.lang = lang
}
export async function setLang(next: Lang) {
  if (next === 'en') await load()
  lang = next
  cache = new Map()
  document.documentElement.lang = next
  try { localStorage.setItem(KEY, next) } catch { /* private mode */ }
  subs.forEach((f) => f())
}
export const useLang = () => useSyncExternalStore((cb) => { subs.add(cb); return () => { subs.delete(cb) } }, () => lang)

const find = (s: string): string | undefined => {
  const w = words.get(s)
  if (w !== undefined) return w
  // The same word at the start of a sentence
  if (s.length > 1) { // (a lone letter means its own thing: "M" is a column, "m" is metres)
    const low = words.get(s[0].toLowerCase() + s.slice(1))
    if (low !== undefined) return low[0]?.toUpperCase() + low.slice(1)
    const up = words.get(s[0].toUpperCase() + s.slice(1))
    if (up !== undefined) return up[1] && up[1] === up[1].toUpperCase() ? up : up[0].toLowerCase() + up.slice(1)
  }
  for (const [re, en] of patterns) {
    const m = re.exec(s)
    if (m) return en.replace(/\{(\w+)\}/g, (_, k) => t(m.groups![k])).replace(/(\d+) ([\w-]+)\(s\)/g, (_, n, w) => `${n} ${w}${n === '1' ? '' : 's'}`)
  }
  // Parts joined with a dot or a comma: "DIF mot LHC · Matchvinnare", "Istid, Mål/60"
  if (s.startsWith('· ')) return `· ${t(s.slice(2))}`
  for (const by of [' · ', ', ']) if (s.includes(by)) { const parts = s.split(by), out = parts.map(t); if (out.some((x, i) => x !== parts[i])) return out.join(by) }
}
export function t(s: string): string {
  if (lang === 'sv' || !s) return s
  const hit = cache.get(s)
  if (hit !== undefined) return hit
  const core = s.trim()
  let out = s
  if (core && /\p{L}/u.test(core)) { const f = find(core.replace(/\s+/g, ' ')); if (f !== undefined) out = s.replace(core, () => f) }
  out = out.replace(/(\d) %/g, '$1%').replace(/^ %$/, '%')
  if (cache.size > 5000) cache.clear()
  cache.set(s, out)
  return out
}
