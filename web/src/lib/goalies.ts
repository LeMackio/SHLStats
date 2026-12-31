// How long each goalie has been in goal, in seconds, from the game's own "goalkeeper in / out" events. shl.se gives no minutes per game.
// Used by fetch-data.mjs too, so it imports nothing.
type GkEvent = { type?: string; in?: unknown; p: number; t: string; side?: string | null; player?: unknown }
const at = (p: number, t: string) => { const [m, s] = String(t).split(':').map(Number); return (Math.min(p, 4) - 1) * 1200 + (m || 0) * 60 + (s || 0) }
export const goalieKey = (side: string, name: unknown) => `${side}|${String(name).toLowerCase().trim()}`
// done: the game is over, so whoever is still in goal stayed for the whole third period (not every game logs them out)
export function goalieSeconds(events: GkEvent[], done = false): Record<string, number> {
  const out: Record<string, number> = {}, since: Record<string, number> = {}
  const list = events.filter((e) => e.p <= 4).map((e) => ({ ...e, at: at(e.p, e.t) })).sort((a, b) => a.at - b.at)
  const last = Math.max(done ? 3600 : 0, ...list.map((e) => e.at))
  for (const e of list) {
    if (e.type !== 'gk' || !e.player || !e.side) continue
    const k = goalieKey(e.side, e.player)
    if (e.in) since[k] ??= e.at
    else if (k in since) { out[k] = (out[k] || 0) + e.at - since[k]; delete since[k] }
  }
  for (const k in since) out[k] = (out[k] || 0) + Math.max(0, last - since[k])
  return out
}
