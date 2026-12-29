import { isEn } from '@/i18n'
import { fmtTime } from './format'
import { isFinal, isLive, type Game } from './types'

// "Slut", "Slut/ÖT", "Live" or the face-off time
export const statusTxt = (g: Game) => isFinal(g) ? (g.so ? 'Slut/str' : g.ot ? 'Slut/ÖT' : 'Slut') : isLive(g) ? 'Live' : fmtTime(g.start)

// Games in the order they start, but your team's first
export const favFirst = (fav?: string | null) => (a: Game, b: Game) => {
  const mine = (g: Game) => +(!!fav && (g.home === fav || g.away === fav))
  return mine(b) - mine(a) || a.start.localeCompare(b.start)
}

// Result for a team in a finished game: v (win), ov (OT/SO win), of (OT/SO loss), f (loss)
export const resultFor = (g: Game, code: string) => {
  const home = g.home === code, mine = (home ? g.hs : g.as)!, theirs = (home ? g.as : g.hs)!, extra = g.ot || g.so
  return mine > theirs ? (extra ? 'ov' : 'v') : (extra ? 'of' : 'f')
}

// 1:a, 2:a, 3:e … 21:a, 22:a, or 1st, 2nd, 3rd … 21st, 22nd
export const ordinal = (n: number) => isEn() ? n + ([11, 12, 13].includes(n % 100) ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th') : `${n}:${[1, 2].includes(n % 10) && ![11, 12].includes(n % 100) ? 'a' : 'e'}`

export const safeUrl = (u?: string | null) => { try { const x = new URL(u || ''); return x.protocol === 'https:' ? x.href : null } catch { return null } }

// Only SHL's video host is ever embedded
export const safeEmbed = (url?: string | null) => {
  try { const u = new URL(url || ''); return u.protocol === 'https:' && /(^|\.)staylive\.tv$/.test(u.hostname) ? u.href : null } catch { return null }
}
