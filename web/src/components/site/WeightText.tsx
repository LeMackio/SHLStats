import { useRef, useState, type CSSProperties, type PointerEvent } from 'react'
import { t } from '@/i18n'
import { enteredPage } from '@/lib/router'

// A title in the variable font: on a new page its letters go from light to their own weight, one after another, and under a
// mouse they thin out around the pointer. Every letter keeps the room its full weight needs, so nothing beside it moves.
// The words are translated before they are split (translate="no": a lone letter is not a word).
export function WeightText({ text: said }: { text: string }) {
  const text = t(said)
  const ref = useRef<HTMLSpanElement>(null)
  const [enter] = useState(enteredPage)
  const letters = () => ref.current?.querySelectorAll<HTMLElement>('.wt-c') ?? []
  const move = (e: PointerEvent) => {
    if (e.pointerType !== 'mouse') return
    const reach = parseFloat(getComputedStyle(ref.current!).fontSize) * 1.6
    letters().forEach((el) => {
      const r = el.getBoundingClientRect(), near = Math.max(0, 1 - Math.abs(e.clientX - (r.left + r.right) / 2) / reach)
      el.style.fontWeight = near ? String(Math.round(700 - 400 * near)) : ''
    })
  }
  const leave = () => letters().forEach((el) => { el.style.fontWeight = '' })
  let i = 0
  return (
    <>
      <span className="sr-only">{text}</span>
      <span ref={ref} className={`wt ${enter ? 'enter' : ''}`} aria-hidden="true" onPointerMove={move} onPointerLeave={leave}>
        {text.split(' ').map((word, w) => (
          <span key={w}>{w > 0 && ' '}<span className="wt-w">{[...word].map((c, k) => <span key={k} className="wt-box" data-c={c}><span className="wt-c" translate="no" style={{ '--n': i++ } as CSSProperties}>{c}</span></span>)}</span></span>
        ))}
      </span>
    </>
  )
}
