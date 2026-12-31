import { useMemo } from 'react'
import { normName } from '@/lib/format'
import { useData } from './context'

export interface Hit { type: 'p' | 't'; id: string; name: string; team: string; pos?: string; key: string; gp: number }

// Players from this season and last, plus the current teams; this season's players rank first
export function useSearchIndex() {
  const { core, cur, prev, codes, tName } = useData()
  return useMemo(() => {
    const out: Hit[] = [], seen = new Set<string>()
    for (const season of [cur, prev]) for (const p of [...core.seasons[season].skaters, ...core.seasons[season].goalies]) {
      if (seen.has(p.id)) continue
      seen.add(p.id)
      out.push({ type: 'p', id: p.id, name: p.name, team: p.team, pos: p.pos, key: normName(p.name), gp: ((p as { gp?: number }).gp || (p as { gpi?: number }).gpi || 0) + (season === cur ? 100 : 0) })
    }
    for (const c of codes) out.push({ type: 't', id: c, name: tName(c), team: c, key: normName(tName(c) + ' ' + c), gp: 1000 })
    return out
  }, [core, cur, prev, codes, tName])
}

// One letter wrong, missing or too many
const near = (a: string, b: string) => {
  if (Math.abs(a.length - b.length) > 1) return false
  let i = 0, j = 0
  while (a[i] === b[i] && i < a.length) i++
  while (a[a.length - 1 - j] === b[b.length - 1 - j] && j < Math.min(a.length, b.length) - i) j++
  return Math.max(a.length, b.length) - i - j <= 1
}

// The best 8 matches for what was typed: names starting with it first, then those where every typed word starts a word in the name (in any
// order, with or without a genitive s), and only if there are none, names one letter away. The most games played goes first.
export function searchHits(index: Hit[], q: string, filter: (h: Hit) => boolean = () => true) {
  const k = normName(q.trim()), typed = k.split(/[\s-]+/)
  if (!k) return []
  const words = (x: Hit) => x.key.split(/[\s-]+/)
  const fits = (x: Hit) => x.key.includes(k) || typed.every((w) => words(x).some((n) => n.startsWith(w) || (w.length > 3 && w === `${n}s`)))
  const all = index.filter(filter), hits = all.filter(fits)
  return (hits.length ? hits : all.filter((x) => typed.every((w) => words(x).some((n) => n.startsWith(w) || (w.length > 3 && near(n, w))))))
    .sort((a, b) => (Number(b.key.startsWith(k)) - Number(a.key.startsWith(k))) || b.gp - a.gp).slice(0, 8)
}
