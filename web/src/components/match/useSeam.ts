import { useCallback, useEffect, useRef } from 'react'
import { enteredPage } from '@/lib/router'

// The seam between the two club colours in the match header moves like liquid: it splashes when the page opens, calms down to
// a soft curve, and a mouse passing over it stirs it up again. Nothing runs once it is still. Sets --seam and --seam-away
// (clip-paths for the two sides) on the element the returned ref is put on. push(side) lets one club's colour surge into the
// other's and run back again: a little for a shot, over the whole header for a goal.
const REST = 1.5, STEPS = 28 // the curve's height at rest (% of the width), and points down the seam
type Push = (side: 'home' | 'away', how: 'goal' | 'shot') => void
export function useSeam(ready: boolean) {
  const ref = useRef<HTMLDivElement>(null), wave = useRef<Push>(() => {})
  const push = useCallback<Push>((side, how) => wave.current(side, how), [])
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
    let amp = !calm && enteredPage() ? 11 : REST, phase = 0, raf = 0, last = 0
    let pushed = 0, target = 0, until = 0 // how far the seam is pushed to one side (% of the width), and until when
    const draw = () => {
      const xs = Array.from({ length: STEPS + 1 }, (_, i) => {
        const y = i / STEPS, x = 56 + pushed - 12 * y + amp * (0.7 * Math.sin(y * 5.2 + phase) + 0.3 * Math.sin(y * 9.5 - phase * 1.4))
        return [x, y * 100]
      })
      // The away side reaches a hair in under the home side, so nothing shows between them
      const pts = (over: number) => xs.map(([x, y]) => `${(x - over).toFixed(2)}% ${y.toFixed(1)}%`).join(', ')
      el.style.setProperty('--seam', `polygon(0 0, ${pts(0)}, 0 100%)`)
      el.style.setProperty('--seam-away', `polygon(100% 0, ${pts(0.4)}, 100% 100%)`)
    }
    const step = (t: number) => {
      const dt = Math.min(0.04, (t - (last || t)) / 1000), extra = amp - REST
      last = t
      amp = REST + extra * Math.exp(-dt * 1.5)
      phase += dt * Math.min(5, extra * 1.6)
      if (target && t > until) { amp = Math.max(amp, Math.abs(target) > 20 ? 9 : 5); target = 0 }
      pushed += (target - pushed) * (1 - Math.exp(-dt * (target ? 7 : 3.5)))
      draw()
      raf = extra > 0.04 || target || Math.abs(pushed) > 0.1 ? requestAnimationFrame(step) : 0
      if (!raf) last = 0
    }
    const stir = (e: PointerEvent) => {
      if (calm || e.pointerType !== 'mouse') return
      const r = el.getBoundingClientRect(), mid = r.left + r.width * (0.56 - 0.12 * (e.clientY - r.top) / r.height)
      if (Math.abs(e.clientX - mid) > r.width * 0.12) return
      amp = Math.min(6, amp + Math.hypot(e.movementX, e.movementY) * 0.05)
      if (!raf) raf = requestAnimationFrame(step)
    }
    wave.current = (side, how) => {
      if (calm) return
      const goal = how === 'goal'
      target = (side === 'home' ? 1 : -1) * (goal ? 75 : 13)
      until = performance.now() + (goal ? 2200 : 280)
      amp = goal ? 11 : 6
      if (!raf) raf = requestAnimationFrame(step)
    }
    draw()
    if (amp > REST) raf = requestAnimationFrame(step)
    el.addEventListener('pointermove', stir)
    return () => { cancelAnimationFrame(raf); el.removeEventListener('pointermove', stir) }
  }, [ready])
  return [ref, push] as const
}
