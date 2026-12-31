import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { dataUrl, useData } from '@/data/context'
import { ageOf, fmtDay, initials, normName, POS_SHORT } from '@/lib/format'
import { safeEmbed, safeUrl } from '@/lib/game'
import { MIN_GP, METRICS, type Card } from '@/lib/cards'
import { shortName } from '@/lib/stats'
import { clubCover, coverColor, onCard, outlineOf, tColor } from '@/lib/teams'
import { pick } from '@/i18n'
import { useTheme } from '@/lib/theme'
import { type Clip, type Lineup, type LineupPlayer, type TeamNews } from '@/lib/types'
import { newsText } from '@/lib/news'
import { enteredPage } from '@/lib/router'
import { useNarrow } from '@/lib/useNarrow'
import { Empty } from './Panel'
import { CleanImg } from './Portrait'
import pcard from './PlayerCard.module.css'
import { Avatar, PlayerLink, Surface, TeamBadge } from './TeamBadge'
import { WeightText } from './WeightText'
import { Logo } from '@/components/site/Logo'

const durTxt = (s?: number) => s ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` : ''

// A video as a card with its thumbnail; clicking opens the player (see VideoDialog)
export function ClipCard({ c, title, sub, big = false }: { c: Clip | null | undefined; title: ReactNode; sub?: ReactNode; big?: boolean }) {
  if (!c || !safeEmbed(c.embed)) return null
  return (
    <button className={`clip ${big ? 'big' : ''}`} data-embed={c.embed} data-title={typeof title === 'string' ? title : undefined}>
      <span className="thumb">{c.thumb && <img src={c.thumb} alt="" loading="lazy" />}<span className="play-ic" />{c.dur ? <span className="dur">{durTxt(c.dur)}</span> : null}</span>
      <span className="ct">{title}</span>{sub && <span className="cs">{sub}</span>}
    </button>
  )
}

// A numbered top list of players: rank, team logo, headshot, name (and a small second line), value
export function LeaderList<T extends { id: string; name: string; team: string }>({ rows, val, fmt = (v) => String(v), team = (r) => r.team, n = 10, sub, avatars = true, logos = true }: {
  rows: T[]
  val: (r: T) => unknown
  fmt?: (v: never) => ReactNode
  team?: (r: T) => string
  n?: number
  sub?: (r: T) => ReactNode
  avatars?: boolean
  logos?: boolean
}) {
  const { fav } = useData()
  if (!rows.length) return <Empty>Ingen statistik ännu.</Empty>
  return (
    <ol className={`lb ${avatars ? '' : 'noav'} ${logos ? '' : 'nologo'}`}>
      {rows.slice(0, n).map((r, i) => (
        <li key={r.id} className={logos && team(r) === fav ? 'fav' : undefined}>
          <span className="r num">{i + 1}</span>
          {logos && <TeamBadge code={team(r)} size={avatars ? '' : 'md'} />}
          {avatars && <Avatar id={r.id} name={r.name} team={team(r)} />}
          <span className="n"><PlayerLink id={r.id} name={r.name} />{sub && <small>{sub(r)}</small>}</span>
          <span className="v">{fmt(val(r) as never)}</span>
        </li>
      ))}
    </ol>
  )
}

// Desktop top card for player and team pages, laid out like a broadcast profile: a thin first line and a big
// uppercase name with a badge and a button, large numbers, a short facts list, a big photo on the right over a
// blurred copy of it, and a stats band along the bottom
export interface RefRow { label: string; cells: [string, ReactNode][] }
export function RefHero({ bg, mark, tc, photo, photoCls = '', first, last, badge, action, big = [], facts = [], rows = [], tabs }: {
  bg?: string
  mark?: string // team code: its logo drawn as outlines behind the name
  tc?: string
  photo?: string
  photoCls?: string
  first?: ReactNode // a player's first name above the last name (teams have only the name)
  last: string
  badge?: ReactNode
  action?: ReactNode
  big?: [string, ReactNode, string?][]
  facts?: [string, ReactNode][]
  rows?: RefRow[]
  tabs?: ReactNode
}) {
  const narrow = useNarrow()
  // A row's column names only show when they differ from the row above
  const keysOf = (r: RefRow) => r.cells.map(([k]) => k).join('|')
  return (
    <section className={`ref ${tc ? 'ref-tinted' : ''}`} style={tc ? ({ '--tc': tc } as React.CSSProperties) : undefined}>
      {/* Behind everything: the club logo as a construction drawing (OutlineLogo). A logo without an SVG gets its outlines from
          this filter instead: edge detection for the lines inside the logo, plus a ring around its shape. */}
      {bg && <>
        <svg className="ref-defs" aria-hidden="true" focusable="false">
          <filter id="ref-outline" x="-2%" y="-2%" width="104%" height="104%" colorInterpolationFilters="sRGB">
            <feConvolveMatrix in="SourceGraphic" order="3" kernelMatrix="-1 -1 -1 -1 8 -1 -1 -1 -1" preserveAlpha="true" result="edges" />
            <feColorMatrix in="edges" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  2.2 2.2 2.2 0 0" result="lines" />
            <feMorphology in="SourceAlpha" operator="dilate" radius="1.6" result="grown" />
            <feComposite in="grown" in2="SourceAlpha" operator="out" result="ring" />
            <feMerge result="all"><feMergeNode in="lines" /><feMergeNode in="ring" /></feMerge>
            <feFlood className="ref-outline-ink" />
            <feComposite in2="all" operator="in" />
          </filter>
        </svg>
        {mark ? <OutlineLogo code={mark} fallback={bg} /> : <img className="ref-mark" src={bg} alt="" />}
      </>}
      {/* Phones: a player's studio background is removed so the player stands on the card */}
      {photo && <RefPhoto src={photo} cls={photoCls} clean={narrow && !photoCls} />}
      {action && <div className="ref-action">{action}</div>}
      <div className="ref-main"><div className="ref-left">
        {first && <div className="ref-first">{first}</div>}
        <div className="ref-namerow">
          <h1 className="ref-last" style={{ '--w': Math.max(...String(last).split(/\s+/).map((x) => x.length)) } as React.CSSProperties}>{typeof last === 'string' ? <WeightText text={last} /> : last}</h1>
          {badge && <span className="ref-badge"><Surface.Provider value={tc ?? null}>{badge}</Surface.Provider></span>}
        </div>
        {big.length > 0 && <>
          <div className="ref-big">{big.map(([k, v, unit]) => <div key={k}><span>{k}</span><b className="num">{v}{unit && <small>{unit}</small>}</b></div>)}</div>
        </>}
        {facts.length > 0 && <dl className="ref-facts">{facts.map(([k, v]) => <FactRow key={k} k={k} v={v} />)}</dl>}
      </div></div>
      {rows.length > 0 && (
        <div className="ref-stats">
          {rows.map((r, i) => {
            const showKeys = i === 0 || keysOf(r) !== keysOf(rows[i - 1])
            return (
              // The stylesheet picks rows by the literal text "--n:6" in the style attribute (phones), so it is written as is
              <div key={r.label} className={`ref-row ${showKeys ? '' : 'nokeys'}`} ref={(el) => { el?.setAttribute('style', `--n:${r.cells.length}`) }}>
                <span className="ref-row-l">{r.label}</span>
                {r.cells.map(([k, v]) => <span key={k} className="ref-cell">{showKeys && <small>{k}</small>}<b className="num">{v}</b></span>)}
              </div>
            )
          })}
        </div>
      )}
      {tabs}
    </section>
  )
}
const FactRow = ({ k, v }: { k: string; v: ReactNode }) => <><dt>{k}</dt><dd>{v}</dd></>

// The club logo drawn as true vector outlines (headers): the logo's own SVG, copied to the site's data by the data
// refresh, with its colours, styles and classes taken out so the stylesheet can stroke every shape with one thin line.
// Sharp at any size. Without an SVG for the team, the picture with the outline filter is used instead.
const OUTLINES: Record<string, string | null> = {}
const SHAPES = 'path, polygon, polyline, rect, circle, ellipse, line'
async function outlineSvg(code: string) {
  if (code in OUTLINES) return OUTLINES[code]
  try {
    const res = await fetch(dataUrl(`logos/${code}.svg`))
    if (!res.ok) throw new Error(String(res.status))
    const doc = new DOMParser().parseFromString(await res.text(), 'image/svg+xml')
    const svg = doc.documentElement
    if (svg.nodeName !== 'svg' || doc.querySelector('parsererror')) throw new Error('not an svg')
    // Shapes the logo never paints (fill none and no stroke, like an artboard frame) would show up as outlines: drop them
    const css = [...svg.querySelectorAll('style')].map((s) => s.textContent || '').join('')
    const hidden = new Set([...css.matchAll(/\.([\w-]+)\s*\{([^}]*)\}/g)].filter((m) => /fill\s*:\s*none/i.test(m[2]) && !/stroke\s*:\s*(?!none)/i.test(m[2])).map((m) => m[1]))
    svg.querySelectorAll(SHAPES).forEach((n) => {
      const fillNone = n.getAttribute('fill') === 'none' || /fill\s*:\s*none/i.test(n.getAttribute('style') || '') || [...n.classList].some((c) => hidden.has(c))
      const stroked = (n.getAttribute('stroke') || 'none') !== 'none' || /stroke\s*:\s*(?!none)/i.test(n.getAttribute('style') || '')
      if (fillNone && !stroked) n.remove()
    })
    svg.querySelectorAll('script, style, foreignObject, image, text').forEach((n) => n.remove())
    for (const n of [svg, ...svg.querySelectorAll('*')]) {
      for (const a of [...n.attributes]) if (/^on/i.test(a.name) || a.name === 'class' || a.name === 'style' || a.name === 'id') n.removeAttribute(a.name)
    }
    svg.querySelectorAll(SHAPES).forEach((n) => { n.removeAttribute('fill'); n.removeAttribute('stroke') })
    svg.removeAttribute('width'); svg.removeAttribute('height')
    svg.setAttribute('preserveAspectRatio', 'xMidYMid meet')
    svg.setAttribute('aria-hidden', 'true')
    return (OUTLINES[code] = new XMLSerializer().serializeToString(svg))
  } catch {
    return (OUTLINES[code] = null)
  }
}
// on: the colour behind it, when that isn't the club's main one. On a new page the lines draw themselves; always: every time the drawing appears (a card that changes club). plan: also the drawing's guides and nodes, at the outermost points of the logo's
// biggest shapes.
type Plan = { nodes: [number, number][]; xs: number[]; ys: number[] }
const PLANS = new Map<string, Plan>() // walking along a logo's shapes is slow (half a second on a phone), so each is done once
export function OutlineLogo({ code, on, fallback, plan = false, always = false }: { code: string; on?: string; fallback?: string; plan?: boolean; always?: boolean }) {
  const box = useRef<HTMLSpanElement>(null)
  const [draw] = useState(() => always || enteredPage())
  const [marks, setMarks] = useState<Plan | null>(null)
  const [svg, setSvg] = useState<string | null | undefined>(() => OUTLINES[code])
  useEffect(() => {
    let off = false
    outlineSvg(code).then((s) => { if (!off) setSvg(s) })
    return () => { off = true }
  }, [code])
  useLayoutEffect(() => {
    const el = box.current
    if (!svg || !el) return
    const shapes = [...el.querySelectorAll<SVGGeometryElement>(SHAPES)]
    const r = el.getBoundingClientRect()
    if (!r.width) return
    // The lines keep their width at any size, so dashes are measured in screen pixels
    if (draw) shapes.forEach((n, i) => {
      const m = n.getScreenCTM()
      n.style.setProperty('--len', String(Math.ceil(n.getTotalLength() * (m ? Math.hypot(m.a, m.b) : 1)) + 2))
      n.style.setProperty('--n', String(Math.min(i, 24)))
    })
    if (!plan || matchMedia('(max-width: 700px)').matches) return // phones don't show it
    const done = PLANS.get(code)
    if (done) { setMarks(done); return }
    const area = (n: SVGGeometryElement) => { const b = n.getBoundingClientRect(); return b.width * b.height }
    const nodes: [number, number][] = []
    for (const n of [...shapes].sort((a, b) => area(b) - area(a)).slice(0, 2)) {
      const m = n.getScreenCTM(), len = n.getTotalLength()
      if (!m || !len) continue
      const pts = Array.from({ length: 120 }, (_, i) => { const p = n.getPointAtLength(len * i / 120).matrixTransform(m); return [(p.x - r.left) / r.width * 100, (p.y - r.top) / r.height * 100] as [number, number] })
      const far = (f: (p: [number, number]) => number) => pts.reduce((a, b) => (f(b) > f(a) ? b : a))
      nodes.push(far((p) => p[0]), far((p) => -p[0]), far((p) => p[1]), far((p) => -p[1]))
    }
    // Nodes on top of each other (a ring inside a ring) become one
    const apart = nodes.filter((p, i) => !nodes.slice(0, i).some((q) => Math.hypot(p[0] - q[0], p[1] - q[1]) < 4))
    // Guides that would lie on top of each other become one
    const spread = (v: number[]) => v.sort((a, b) => a - b).filter((x, i, all) => !i || x - all[i - 1] > 3)
    const found = { nodes: apart, xs: spread(nodes.map((p) => p[0])), ys: spread(nodes.map((p) => p[1])) }
    PLANS.set(code, found)
    setMarks(found)
  }, [svg, plan, draw, code])
  if (svg) return <>
    {marks && (
      <span className={`ref-plan ${draw ? 'draw' : ''}`} aria-hidden="true">
        {marks.xs.map((x) => <i key={`x${x}`} className="gx" style={{ left: `${x}%` }} />)}
        {marks.ys.map((y) => <i key={`y${y}`} className="gy" style={{ top: `${y}%` }} />)}
        {marks.nodes.map(([x, y], i) => <b key={i} style={{ left: `${x}%`, top: `${y}%`, '--n': i } as React.CSSProperties} />)}
      </span>
    )}
    <span ref={box} className={`ref-mark-svg ${draw ? 'draw' : ''}`} style={{ '--edge': outlineOf(code, on) } as React.CSSProperties} aria-hidden="true" dangerouslySetInnerHTML={{ __html: svg }} />
  </>
  if (svg === null && fallback) return <img className="ref-mark" src={fallback} alt="" />
  return null
}

// The hero's photo; on phones a player photo gets its studio background removed (shared with the leader cards)
function RefPhoto({ src, cls, clean }: { src: string; cls: string; clean: boolean }) {
  const [broken, setBroken] = useState(false)
  if (broken) return null
  if (clean) return <CleanImg key={src} src={src} className="ref-photo" />
  return <img className={`ref-photo ${cls}`} src={src} alt="" onError={() => setBroken(true)} />
}

// Follow a team: a small button in the profile card's top-right corner (a filled star once it is your team)
export function FavButton({ code }: { code: string }) {
  const { fav, setFav } = useData()
  const isFav = fav === code
  return (
    <button className="ref-btn" aria-pressed={isFav} onClick={() => setFav(isFav ? null : code)}>
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">{isFav ? <path d="M5 12.5l4.5 4.5L19 7.5" /> : <path d="M12 5v14M5 12h14" />}</svg>
      {isFav ? 'Följer' : 'Följ'}
    </button>
  )
}

// Regular players who are not in a line-up: at least 40 % of the team's games this season, still in the squad, but not
// on the team sheet, and anyone else in the squad who is known to be injured. core.out has the reason where somebody has given one.
function useAbsent(L: Lineup | null | undefined, code: string, on: boolean) {
  const { core, cur } = useData()
  if (!on || !L) return []
  const listed = new Set<string>()
  for (const p of [...Object.values(L.F || {}).flat(), ...Object.values(L.D || {}).flat(), ...(L.G || [])]) {
    if (p.id) listed.add(p.id)
    listed.add(normName(p.name))
  }
  const teamGp = core.standings.find((t) => t.code === code)?.gp || 0
  const min = Math.max(2, Math.ceil(teamGp * 0.4))
  const squad = new Set((core.rosters?.[code] || []).map((p) => p.id))
  const s = core.seasons[cur], out = core.out || {}, gp = new Map([...s.skaters.map((p) => [p.id, p.gp] as const), ...s.goalies.map((p) => [p.id, p.gpi] as const)])
  const regulars = [
    ...s.skaters.filter((p) => p.team === code && p.gp >= min).map((p) => ({ id: p.id, name: p.name, num: p.num, pos: p.pos, gp: p.gp })),
    ...s.goalies.filter((p) => p.team === code && p.gpi >= min).map((p) => ({ id: p.id, name: p.name, num: p.num, pos: 'GK', gp: p.gpi })),
  ].filter((p) => !squad.size || squad.has(p.id)), ids = new Set(regulars.map((p) => p.id))
  const others = (core.rosters?.[code] || []).filter((p) => !ids.has(p.id) && out[p.id]?.r && !out[p.id].jvm).map((p) => ({ id: p.id, name: p.name, num: p.num, pos: p.pos, gp: gp.get(p.id) || 0 }))
  return [...regulars, ...others].filter((p) => !out[p.id]?.back && !listed.has(p.id) && !listed.has(normName(p.name))).map((p) => ({ ...p, out: out[p.id] })).sort((a, b) => b.gp - a.gp)
}

// A team's lines: goalies, forward lines and defence pairs as rows of player chips.
// absent: also list the regulars missing from it (coming and live games, the team page)
export function LineupGrid({ L, code, absent: showAbsent = false }: { L: Lineup | null | undefined; code: string; absent?: boolean }) {
  const absent = useAbsent(L, code, showAbsent)
  if (!L) return <Empty>Ingen uppställning ännu. Den visas efter lagets första match.</Empty>
  const chip = (r: LineupPlayer | undefined, i: number) => {
    if (!r) return <span key={i} className="lu-p empty" />
    const inner = <><Avatar id={r.id} name={r.name} team={code} eager /><b>{shortName(r.name)}</b><small>#{r.num || '–'}{POS_SHORT[r.pos || ''] ? ` · ${POS_SHORT[r.pos || '']}` : ''}</small></>
    return r.id ? <a key={i} className="lu-p" href={`/spelare/${encodeURIComponent(r.id)}`}>{inner}</a> : <div key={i} className="lu-p">{inner}</div>
  }
  const row = (lab: string, list: LineupPlayer[] | undefined, n: number) => (
    <div className="lu-row" key={lab}><span className="lu-lab">{lab}</span><div className={`lu-chips n${n}`}>{Array.from({ length: n }, (_, i) => chip(list?.[i], i))}</div></div>
  )
  const keys = (o?: Record<string, unknown>) => Object.keys(o || {}).filter((k) => k !== 'null').sort((a, b) => +a - +b)
  return (
    <div className="lu">
      <div className="lu-col">{keys(L.F).map((k) => row(`Kedja ${k}`, L.F![k], 3))}</div>
      <div className="lu-col">
        {keys(L.D).map((k) => row(`Backpar ${k}`, L.D![k], 2))}
        {L.G?.length ? row('Målvakter', L.G.slice(0, 2), 2) : null}
      </div>
      {absent.length > 0 && <>
        <div className="lu-row lu-out">
          <span className="lu-lab" title="Ordinarie spelare utanför uppställningen">Saknas</span>
          <div className="lu-chips n3">
            {absent.map((p) => (
              <a key={p.id} className="lu-p out" href={`/spelare/${encodeURIComponent(p.id)}`} title={p.out?.d ? `${p.name}: ${fmtDay(p.out.d)}` : p.name}>
                <Avatar id={p.id} name={p.name} team={code} eager /><b>{shortName(p.name)}</b>
                {p.out?.r ? <small><strong>{pick(...p.out.r)}</strong>{p.out.t && <span>{pick(...p.out.t)}</span>}</small>
                  : <small>#{p.num || '–'}{POS_SHORT[p.pos || ''] ? ` · ${POS_SHORT[p.pos || '']}` : ''} · {p.gp} M</small>}
              </a>
            ))}
          </div>
        </div>
      </>}
    </div>
  )
}

// The player card on a player's own page: the impact number and the percentiles, in the team's colour
export function PlayerCardCompact({ x }: { x: Card }) {
  useTheme()
  const grpName = x.grp === 'G' ? 'målvakter' : x.grp === 'D' ? 'backar' : 'forwards', minGp = x.minGp || MIN_GP, pct = Math.round(x.impact * 100)
  const tc = onCard(x.team)
  // The impact as a ring in the team colour; each percentile as a bar row
  const R = 34, C = 2 * Math.PI * R
  return (
    <div className={pcard.card} style={{ '--tc': tc } as React.CSSProperties}>
      <div className={pcard.top}>
        <svg className={pcard.ring} viewBox="0 0 84 84" aria-hidden="true">
          <circle cx="42" cy="42" r={R} className={pcard.track} />
          <circle cx="42" cy="42" r={R} className={pcard.fill} strokeDasharray={`${C * x.impact} ${C}`} transform="rotate(-90 42 42)" />
        </svg>
        <span className={pcard.pct}><b className="num">{pct}</b><small>%</small></span>
        <div className={pcard.who}>
          <span className={pcard.k}>Påverkan</span>
          <b>Bättre än {pct} % av SHL-{grpName}</b>
          {x.role && <span className={pcard.role}>{x.role}</span>}
        </div>
      </div>
      <div className={pcard.grid}>
        {(x.metrics || METRICS).map((m) => {
          const p = x.pct[m.k], c = pColor(p, tc)
          return (
            <div key={m.k} className={pcard.row}>
              <span className={pcard.label}>{m.label}</span>
              <span className={pcard.bar}><i style={{ width: `${Math.max(2, p * 100)}%`, background: c }} /></span>
              <b className="num">{Math.round(p * 100)}</b>
            </div>
          )
        })}
      </div>
      {x.gp < minGp && <span className="small-sample">Litet underlag, {Math.round(x.gp)} matcher</span>}
    </div>
  )
}

// A percentile's bar: red under 25, grey under 50, the team colour above
const pColor = (p: number, tc: string) => (p < 0.25 ? 'var(--bad)' : p < 0.5 ? 'color-mix(in oklab, var(--foreground) 35%, transparent)' : tc)

// The full player card (Nexus): photo on the club colour, impact, role and every percentile
export function PlayerCard({ x, link = true }: { x: Card; link?: boolean }) {
  const { headshots, tName } = useData()
  useTheme()
  const tc = onCard(x.team)
  const [broken, setBroken] = useState(false)
  const grpName = x.grp === 'G' ? 'målvakter' : x.grp === 'D' ? 'backar' : 'forwards', minGp = x.minGp || MIN_GP
  const [first, ...rest] = String(x.name).split(' ')
  const name = <><span>{first}</span>{rest.join(' ')}</>
  const photo = headshots[x.id]?.[1]
  return (
    <article className="pcard" style={{ '--tc': tColor(x.team) } as React.CSSProperties}>
      <div className="pc-top pc-hero" style={clubCover(x.team)}>
        <span className="pc-num" aria-hidden="true">{x.num ?? ''}</span>
        {photo && !broken ? <img className="pc-img" src={photo} alt="" onError={() => setBroken(true)} /> : <span className="pc-ini">{initials(x.name)}</span>}
        <div className="pc-war"><span className="lbl">Påverkan</span><span className="big num">{Math.round(x.impact * 100)}%</span></div>
        <div className="pc-info">
          <div className="pc-team"><Surface.Provider value={coverColor(x.team)}><TeamBadge code={x.team} size="md" /></Surface.Provider><span>{tName(x.team)} · #{x.num ?? '–'} · {x.grp === 'G' ? 'MV' : POS_SHORT[x.pos] || 'F'}</span></div>
          <h3 className="pc-name">{link ? <a href={`/spelare/${encodeURIComponent(x.id)}`}>{name}</a> : name}</h3>
          <div className="pc-meta"><span>Ålder <b>{ageOf(x.born)}</b></span><span>Roll <b>{x.role || '–'}</b></span></div>
        </div>
      </div>
      <div className="pc-grid" title={`Percentil bland SHL-${grpName}`}>
        {(x.metrics || METRICS).map((m) => {
          const p = x.pct[m.k]
          return <div key={m.k} className="metric"><span>{m.label}</span><span className="bar"><i style={{ width: `${Math.max(3, p * 100)}%`, background: pColor(p, tc) }} /></span><span className="pct num">{Math.round(p * 100)}%</span></div>
        })}
      </div>
      <div className="pc-foot">
        {x.gp < minGp ? <span className="small-sample">Litet underlag, {Math.round(x.gp)} matcher</span> : <span />}
        <Logo />
      </div>
    </article>
  )
}

// News about a team: the club's own site plus SHL articles that name the team; each opens at the source
export function TeamNewsCards({ code, news }: { code: string; news: TeamNews[] }) {
  return <>{news.map(newsText).map((n, i) => {
    const u = safeUrl(n.url)
    if (!u) return null
    return (
      <a key={i} className="tnews" href={u} target="_blank" rel="noopener">
        <span className="tn-img">{n.img ? <HideOnError src={n.img} /> : <TeamBadge code={code} size="xl" />}</span>
        <span className="tn-body"><span className="tn-meta">{n.src} · {fmtDay(n.date)}</span><b translate="no" lang={n.lang}>{n.title}</b><span className="tn-intro" translate="no" lang={n.lang}>{n.intro}</span></span>
      </a>
    )
  })}</>
}
function HideOnError({ src }: { src: string }) {
  const [gone, setGone] = useState(false)
  return gone ? null : <img src={src} alt="" loading="lazy" onError={() => setGone(true)} />
}

// SHL news as a carousel: rotates every 7 seconds, pauses while you hover or focus it; arrows and dots. On phones the slides
// lie side by side in a row the finger scrolls (look.css), and the dots follow the row.
export function NewsBox() {
  const { core } = useData()
  // The box is mostly picture, so news without one is left to the news page
  const all = (core.news || []).map(newsText), pics = all.filter((x) => x.img), news = pics.length ? pics : all
  const [i, setI] = useState(0)
  const paused = useRef(false)
  const n = news.length
  const track = useRef<HTMLDivElement>(null), at = useRef(0)
  useEffect(() => { at.current = i }, [i])
  const go = useCallback((k: number) => {
    const to = ((k % n) + n) % n, el = track.current
    if (el && el.scrollWidth > el.clientWidth + 1) el.scrollTo({ left: to * el.clientWidth, behavior: 'smooth' })
    else setI(to)
  }, [n])
  useEffect(() => {
    if (n < 2 || matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const t = setInterval(() => { if (!paused.current && document.visibilityState === 'visible') go(at.current + 1) }, 7000)
    return () => clearInterval(t)
  }, [n, go])
  if (!n) return <div className="news news-empty"><p>Inga nyheter just nu.</p></div>
  return (
    <div className="news" id="news" aria-roledescription="karusell" aria-label="Senaste nyheterna från SHL"
      onMouseEnter={() => { paused.current = true }} onMouseLeave={() => { paused.current = false }}
      onFocus={() => { paused.current = true }} onBlur={() => { paused.current = false }}
      onTouchStart={() => { paused.current = true }}>
      <div className="nslides" ref={track} onScroll={(e) => setI(Math.round(e.currentTarget.scrollLeft / e.currentTarget.clientWidth))}>
        {news.map((item, k) => (
          <a key={item.id} className={`nslide ${k === i ? 'on' : ''}`} href={`/nyheter/${encodeURIComponent(item.id)}`} aria-hidden={k !== i} tabIndex={k === i ? 0 : -1}>
            {item.img && <img src={item.img} alt="" loading={k ? 'lazy' : undefined} />}
            <span className="nslide-shade" />
            <span className="nslide-text"><span className="nslide-meta">{item.label ? `${item.label} · ` : ''}{fmtDay(item.date)}</span><b translate="no" lang={item.lang}>{item.title}</b><span translate="no" lang={item.lang} className="nslide-intro">{item.intro}</span></span>
          </a>
        ))}
      </div>
      <div className="nctrl">
        <button className="nnav" aria-label="Föregående nyhet" onClick={() => go(i - 1)}>‹</button>
        {news.map((_, k) => <button key={k} className={`ndot ${k === i ? 'on' : ''}`} aria-label={`Nyhet ${k + 1}`} onClick={() => go(k)} />)}
        <button className="nnav" aria-label="Nästa nyhet" onClick={() => go(i + 1)}>›</button>
      </div>
    </div>
  )
}

