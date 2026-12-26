import { useEffect, useRef } from 'react'

// A goalie mask in line art that turns to look at the pointer (on phones, at the last tap). In the footer it is also the
// button back to the top. The mask is a set of curves on an egg shape, turned and drawn flat.
type P = [number, number, number]
const B = 1.2 // the egg's height; its width and depth are 1
const on = (x: number, y: number): P => [x, y, Math.sqrt(Math.max(0, 1 - x * x - (y / B) ** 2))] // the point on the front, y down
const curve = (f: (t: number) => P, n = 24) => Array.from({ length: n + 1 }, (_, i) => f(i / n))
const pow = (v: number, e: number) => Math.sign(v) * Math.abs(v) ** e
const ring = (cx: number, cy: number, rx: number, ry: number, e = 1, n = 32) => curve((t) => on(cx + rx * pow(Math.cos(t * 2 * Math.PI), e), cy + ry * pow(Math.sin(t * 2 * Math.PI), e)), n)
// Narrower towards the chin
const taper = (pts: P[]) => pts.map(([x, y]) => on(x * (1 - 0.3 * Math.max(0, y) ** 1.6), y))
const bar = (x0: number, y0: number, x1: number, y1: number) => curve((t) => on(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t), 8)
const stripe = (x: number) => curve((t) => { const a = 0.52 + t * 2, w = Math.sqrt(1 - x * x); return [x, -B * w * Math.sin(a), w * Math.cos(a)] })
const LINES = [
  taper(ring(0, 0.2, 0.76, 0.66, 0.66)), // the opening
  taper(bar(-0.76, 0.3, 0.76, 0.3)), taper(bar(-0.7, 0.56, 0.7, 0.56)), // the cage
  taper(bar(-0.4, 0.3, -0.4, 0.84)), bar(0, 0.3, 0, 0.86), taper(bar(0.4, 0.3, 0.4, 0.84)),
  stripe(-0.2), stripe(0.2), // the painted stripe over the top
]
const EYES = [ring(-0.28, -0.04, 0.08, 0.16, 0.8, 16), ring(0.28, -0.04, 0.08, 0.16, 0.8, 16)]
const S = 34, C = 48 // the scale and middle of the drawing

function path(pts: P[], yaw: number, pitch: number) {
  const [cy, sy, cp, sp] = [Math.cos(yaw), Math.sin(yaw), Math.cos(pitch), Math.sin(pitch)]
  let d = '', pen = false
  for (const [x, y, z] of pts) {
    const x1 = x * cy + z * sy, z1 = z * cy - x * sy, y1 = y * cp + z1 * sp, z2 = z1 * cp - y * sp
    if (z2 < 0) { pen = false; continue } // behind the mask
    d += `${pen ? 'L' : 'M'}${(C + x1 * S).toFixed(1)} ${(C + y1 * S).toFixed(1)}`
    pen = true
  }
  return d
}

export function GoalieMask() {
  const ref = useRef<SVGSVGElement>(null)
  useEffect(() => {
    const svg = ref.current!, lines = svg.querySelectorAll<SVGPathElement>('.gm-l'), eyes = svg.querySelectorAll<SVGPathElement>('.gm-e'), shell = svg.querySelector('.gm-shell')!
    let yaw = 0.35, pitch = 0.05, toYaw = yaw, toPitch = pitch, raf = 0, seen = false
    const draw = () => {
      lines.forEach((p, i) => p.setAttribute('d', path(LINES[i], yaw, pitch)))
      eyes.forEach((p, i) => p.setAttribute('d', path(EYES[i], yaw, pitch)))
      const h = S * Math.hypot(B * Math.cos(pitch), Math.sin(pitch)), [l, r] = [C - S, C + S]
      shell.setAttribute('d', `M${l} ${C}A${S} ${h} 0 0 1 ${r} ${C}C${r} ${C + h * 0.7} ${C + S * 0.6} ${C + h} ${C} ${C + h}S${l} ${C + h * 0.7} ${l} ${C}Z`)
    }
    const step = () => {
      yaw += (toYaw - yaw) * 0.14; pitch += (toPitch - pitch) * 0.14
      draw()
      raf = Math.abs(toYaw - yaw) + Math.abs(toPitch - pitch) > 0.002 ? requestAnimationFrame(step) : 0
    }
    const look = (e: PointerEvent) => {
      if (!seen) return
      const r = svg.getBoundingClientRect(), dx = e.clientX - (r.left + r.right) / 2, dy = e.clientY - (r.top + r.bottom) / 2
      toYaw = 0.95 * Math.tanh(dx / 260); toPitch = 0.6 * Math.tanh(dy / 260)
      if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
      if (!raf) raf = requestAnimationFrame(step)
    }
    draw()
    const io = new IntersectionObserver(([x]) => { seen = x.isIntersecting })
    io.observe(svg)
    window.addEventListener('pointermove', look, { passive: true })
    window.addEventListener('pointerdown', look, { passive: true })
    return () => { io.disconnect(); cancelAnimationFrame(raf); window.removeEventListener('pointermove', look); window.removeEventListener('pointerdown', look) }
  }, [])
  const art = (
    <svg ref={ref} viewBox="0 0 96 96" aria-hidden="true">
      <path className="gm-shell" />
      {LINES.map((_, i) => <path key={i} className="gm-l" />)}
      <g className="gm-eyes">{EYES.map((_, i) => <path key={i} className="gm-e" />)}</g>
    </svg>
  )
  return <button className="gm" aria-label="Till toppen" title="Till toppen" onClick={() => window.scrollTo({ top: 0, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })}>{art}</button>
}
