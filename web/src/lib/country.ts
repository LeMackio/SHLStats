import { LIVE_API } from '@/data/live'

// Is the visitor in Sweden? Cloudflare answers with the country on every address of the live relay (/cdn-cgi/trace), so nothing has to be
// deployed for it. The clock's time zone decides if that takes too long or is blocked. Asked once per visit.
const KEY = 'shlstats-abroad'
const store = (v?: string) => { try { if (v) sessionStorage.setItem(KEY, v); return sessionStorage.getItem(KEY) } catch { return null } }

export async function isAbroad(): Promise<boolean> {
  // Search engines read the site from other countries, and should find it in Swedish like its titles and descriptions
  if (/bot|crawl|spider|preview|facebookexternalhit/i.test(navigator.userAgent)) return false
  const known = store()
  if (known) return known === '1'
  let loc: string | undefined
  try {
    const r = await fetch(`${LIVE_API}/cdn-cgi/trace`, { signal: AbortSignal.timeout(900) })
    loc = (await r.text()).match(/^loc=([A-Z]{2})$/m)?.[1]
  } catch { /* the time zone below */ }
  const abroad = loc ? loc !== 'SE' : Intl.DateTimeFormat().resolvedOptions().timeZone !== 'Europe/Stockholm'
  if (loc) store(abroad ? '1' : '0')
  return abroad
}
