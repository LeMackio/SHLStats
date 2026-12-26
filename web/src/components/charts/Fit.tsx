import { useLayoutEffect, useRef, useState, type ReactNode } from 'react'

// A box that tells what is drawn in it how wide it is. Charts draw at that width, so their text keeps its size and the chart
// uses the room it has, on a phone as on a large screen.
export function Fit({ children, className = '' }: { children: (width: number) => ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null)
  const [w, setW] = useState(0)
  useLayoutEffect(() => {
    const el = ref.current!
    const ro = new ResizeObserver(() => setW(Math.round(el.clientWidth)))
    setW(Math.round(el.clientWidth))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  return <div ref={ref} className={`chart ${className}`}>{w > 0 && children(w)}</div>
}
