import { useEffect, useState } from 'react'

// A score that rolls like the figures on an old scoreboard: from zero when the page opens, then on to the new number when
// a goal goes in. id names the number, so it doesn't start over when the page is drawn again.
const LAST = new Map<string, number>()
export function RollNumber({ id, value }: { id: string; value: number }) {
  const [shown, setShown] = useState(LAST.get(id) ?? 0)
  useEffect(() => {
    LAST.set(id, value)
    const raf = requestAnimationFrame(() => setShown(value))
    return () => cancelAnimationFrame(raf)
  }, [id, value])
  const len = String(value).length
  return (
    <span className="roll">
      <span className="sr-only">{value}</span>
      {[...String(shown).padStart(len, '0')].map((d, i) => (
        <span key={len - i} className="roll-d" aria-hidden="true"><span style={{ transform: `translateY(${-10 * +d}%)` }}>{Array.from({ length: 10 }, (_, k) => <i key={k}>{k}</i>)}</span></span>
      ))}
    </span>
  )
}
