import { useEffect, useRef, type CSSProperties } from 'react'

// A goalie mask seen from the front: the shell with its painted crown and jaw vents, and a cat-eye cage in the opening. In the
// footer it is the button back to the top, and it turns to look at the pointer (on phones, at the last tap): the parts nearer
// the viewer move further (--d), so the flat drawing seems to turn.
const SHELL = 'M60 5C88 5 104 25 105 53c.4 10-1 18-1 25 0 8-3 14-5 21-3 13-12 24-23 33-9 7-23 7-32 0-11-9-20-20-23-33-2-7-5-13-5-21 0-7-1.4-15-1-25C16 25 32 5 60 5Z'
const OPENING = 'M60 53c7 0 11-6 20-7 8-.8 12 3 12.5 11 .4 9-1 18-3 26-2.5 10-8.5 19-16.5 25-7 5-19 5-26 0-8-6-14-15-16.5-25-2-8-3.4-17-3-26 .5-8 4.5-11.8 12.5-11 9 1 13 7 20 7Z'
// The cage: a frame around each eye, the nose bars between them, and bars down to the chin
const EYES = ['M31 58c5-7 17-7 23 3 2 4 .5 9-3 11-7 4-16 3-19-3-2-4-3-7-1-11Z', 'M89 58c-5-7-17-7-23 3-2 4-.5 9 3 11 7 4 16 3 19-3 2-4 3-7 1-11Z']
const BARS = ['M60 53v60', 'M32 82c18 5 38 5 56 0', 'M37 95c15 5 31 5 46 0', 'M46 73c-1 12 0 25 3 36', 'M74 73c1 12 0 25-3 36']
const VENTS = ['M22 60v14', 'M98 60v14', 'M25 82l3 13', 'M95 82l-3 13', 'M54 124h12']
const SCREWS: [number, number][] = [[27, 47], [93, 47], [36, 107], [84, 107]]

const layer = (d: number) => ({ '--d': d }) as CSSProperties

export function GoalieMask() {
  const ref = useRef<SVGSVGElement>(null)
  useEffect(() => {
    const svg = ref.current!
    let x = 0, y = 0, toX = 0, toY = 0, raf = 0, seen = false
    const step = () => {
      x += (toX - x) * 0.14; y += (toY - y) * 0.14
      svg.style.setProperty('--x', x.toFixed(3)); svg.style.setProperty('--y', y.toFixed(3))
      raf = Math.abs(toX - x) + Math.abs(toY - y) > 0.004 ? requestAnimationFrame(step) : 0
    }
    const look = (e: PointerEvent) => {
      if (!seen || matchMedia('(prefers-reduced-motion: reduce)').matches) return
      const r = svg.getBoundingClientRect()
      toX = Math.tanh((e.clientX - (r.left + r.right) / 2) / 260); toY = Math.tanh((e.clientY - (r.top + r.bottom) / 2) / 260)
      if (!raf) raf = requestAnimationFrame(step)
    }
    const io = new IntersectionObserver(([e]) => { seen = e.isIntersecting })
    io.observe(svg)
    window.addEventListener('pointermove', look, { passive: true })
    window.addEventListener('pointerdown', look, { passive: true })
    return () => { io.disconnect(); cancelAnimationFrame(raf); window.removeEventListener('pointermove', look); window.removeEventListener('pointerdown', look) }
  }, [])
  return (
    <button className="gm" aria-label="Till toppen" title="Till toppen" onClick={() => window.scrollTo({ top: 0, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })}>
      <svg ref={ref} viewBox="0 0 120 142" aria-hidden="true">
        <defs><clipPath id="gm-shell"><path d={SHELL} /></clipPath></defs>
        {/* The backplate's straps behind the ears */}
        <path className="gm-strap" style={layer(-3)} d="M12 58h10v12H12zM98 58h10v12H98z" />
        <path className="gm-shell" d={SHELL} />
        <g clipPath="url(#gm-shell)">
          {/* The painted crown: two sweeps that meet over the brow */}
          <path className="gm-paint" style={layer(3)} d="M60 47C52 40 46 22 47 -4H73C74 22 68 40 60 47ZM10 52C18 36 26 30 40 37 30 40 24 46 21 57ZM110 52C102 36 94 30 80 37 90 40 96 46 99 57Z" />
          <g style={layer(3.5)}>{VENTS.map((d) => <path key={d} className="gm-vent" d={d} />)}</g>
        </g>
        <path className="gm-hole" style={layer(4)} d={OPENING} />
        <g className="gm-eyes" style={layer(8)}><circle cx="43.5" cy="64" r="3.2" /><circle cx="76.5" cy="64" r="3.2" /></g>
        <g className="gm-cage" style={layer(6)}>
          <path d={OPENING} />{EYES.map((d) => <path key={d} d={d} />)}{BARS.map((d) => <path key={d} d={d} />)}
        </g>
        <g style={layer(4.5)}>{SCREWS.map(([cx, cy]) => <circle key={`${cx}${cy}`} className="gm-screw" cx={cx} cy={cy} r="2.6" />)}</g>
      </svg>
    </button>
  )
}
