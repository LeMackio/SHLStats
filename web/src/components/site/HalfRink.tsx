import type { ReactNode } from 'react'

// Half a rink from above with the net at the top, to scale: 1 unit is 1 dm, x out from the goal line, y sideways as the shooter
// sees it. What is drawn on it (children) uses the same units through at().
export const at = (s: { x: number; y: number }) => ({ cx: 150 + s.y, cy: 40 + s.x })
export function HalfRink({ depth = 200, children, label, onPoint }: { depth?: number; children?: ReactNode; label: string; onPoint?: (p: { x: number; y: number }) => void }) {
  const H = depth + 40
  const point = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!onPoint) return
    const m = e.currentTarget.getScreenCTM()
    if (!m) return
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse())
    onPoint({ x: Math.round(Math.min(depth - 4, Math.max(2, p.y - 40))), y: Math.round(Math.min(142, Math.max(-142, p.x - 150))) })
  }
  return (
    <svg className="hrink" viewBox={`0 0 300 ${H}`} role="img" aria-label={label} onPointerDown={point} onPointerMove={(e) => { if (e.buttons || (onPoint && e.pointerType === 'mouse' && e.buttons === 1)) point(e) }}>
      <path className="hr-ice" d={`M0 ${H}V85A85 85 0 0 1 85 0H215A85 85 0 0 1 300 85V${H}Z`} />
      <g className="hr-line">
        <path d="M13 40H287" />
        <circle cx="80" cy="100" r="45" /><circle cx="220" cy="100" r="45" />
        {depth > 172 && <path d="M0 212H300" />}
      </g>
      <circle className="hr-dot" cx="80" cy="100" r="3.5" /><circle className="hr-dot" cx="220" cy="100" r="3.5" />
      <path className="hr-crease" d="M132 40A18 18 0 0 0 168 40Z" />
      <rect className="hr-net" x="140.8" y="28" width="18.4" height="12" rx="3" />
      {children}
    </svg>
  )
}
