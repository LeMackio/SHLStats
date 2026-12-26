import { useState } from 'react'
import { store } from '@/lib/format'

// Reactions to what happens in a game: goalie masks with a face each. A visitor's own choice, kept in this browser.
const eye = (d: string) => <path d={d} />
const dots = <><circle className="fill" cx="11.5" cy="15.5" r="1.7" /><circle className="fill" cx="20.5" cy="15.5" r="1.7" /></>
const FACES = {
  jubel: { label: 'Jubel', face: <>{eye('M9.3 16.3q2-3.2 4.2 0M18.5 16.3q2-3.2 4.2 0')}<path className="fill" d="M11 20h10q-.6 5-5 5t-5-5z" /></> },
  karlek: { label: 'Kärlek', face: <><path className="fill" d="M11.5 18.2c-5-3.4-2-6.4 0-4 2-2.4 5 .6 0 4zM20.5 18.2c-5-3.4-2-6.4 0-4 2-2.4 5 .6 0 4z" />{eye('M12 21.5q4 3.5 8 0')}</> },
  chock: { label: 'Chock', face: <><circle cx="11.5" cy="15" r="2.4" /><circle cx="20.5" cy="15" r="2.4" /><ellipse className="fill" cx="16" cy="22.5" rx="2.2" ry="2.8" /></> },
  ilska: { label: 'Ilska', face: <>{dots}{eye('M8.8 11.8l5 2M23.2 11.8l-5 2M11 23l2-2 2 2 2-2 2 2 2-2')}</> },
  sorg: { label: 'Sorg', face: <>{dots}{eye('M12 23.5q4-3.5 8 0')}<path className="fill" d="M23.3 17.8q2.6 4 0 4t0-4z" /></> },
}
export type Reaction = keyof typeof FACES
export const Mask = ({ kind }: { kind: Reaction }) => (
  <svg className="mask" viewBox="0 0 32 32" aria-hidden="true">
    <path d="M16 1.8C23.8 1.8 28.5 7.8 28.5 15.5S23 30.2 16 30.2 3.5 23.2 3.5 15.5 8.2 1.8 16 1.8zM14.2 2v5.5M17.8 2v5.5" />{FACES[kind].face}
  </svg>
)

const KEY = 'shlstats-reactions', KEEP = 200 // the newest this many
const all: Record<string, Reaction> = (() => { try { return JSON.parse(store.get(KEY) ?? '{}') } catch { return {} } })()
export const reactionTo = (id: string): Reaction | undefined => (all[id] in FACES ? all[id] : undefined)
function react(id: string, kind: Reaction | null) {
  delete all[id]
  if (kind) all[id] = kind
  for (const old of Object.keys(all).slice(0, -KEEP)) delete all[old]
  store.set(KEY, JSON.stringify(all))
}

// One row of masks. The chosen one is solid; choosing it sends up a handful of the same mask, once.
export function Reactions({ id, onChange }: { id: string; onChange: () => void }) {
  const [burst, setBurst] = useState<{ kind: Reaction; n: number } | null>(null)
  const mine = reactionTo(id)
  const choose = (kind: Reaction) => {
    const on = mine !== kind
    react(id, on ? kind : null)
    setBurst(on ? { kind, n: (burst?.n ?? 0) + 1 } : null)
    onChange()
  }
  return (
    <div className="rea" role="group" aria-label="Reagera">
      {(Object.keys(FACES) as Reaction[]).map((k) => (
        <button key={k} type="button" aria-pressed={mine === k} aria-label={FACES[k].label} title={FACES[k].label} onClick={() => choose(k)}>
          <Mask kind={k} />
          {burst?.kind === k && (
            <span className="rea-up" key={burst.n} aria-hidden="true">
              {Array.from({ length: 7 }, (_, i) => <i key={i} style={{ '--x': `${(i - 3) * 15}px`, '--y': `${-62 - ((i * 37) % 40)}px`, '--r': `${(i - 3) * 11}deg`, '--n': (i * 3) % 7 } as React.CSSProperties}><Mask kind={k} /></i>)}
            </span>
          )}
        </button>
      ))}
    </div>
  )
}
