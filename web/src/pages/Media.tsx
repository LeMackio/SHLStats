import { motion, useReducedMotion } from 'motion/react'
import { useMemo, useRef, useState, type CSSProperties } from 'react'
import { SearchField } from '@/components/arc/search-field/search-field'
import { Select } from '@/components/arc/select/select'
import { CountUp } from '@/components/site/CountUp'
import { at, HalfRink } from '@/components/site/HalfRink'
import { PageHead, Seg } from '@/components/site/Layout'
import { Empty, PageState, Panel, RoundButton, Skeleton } from '@/components/site/Panel'
import { ClipCard } from '@/components/site/Pieces'
import { TeamBadge } from '@/components/site/TeamBadge'
import { useData } from '@/data/context'
import { edgeFile, metres, videosOf, type Edge, type GoalVideo, type Video } from '@/data/edge'
import { mediaFile, useFile } from '@/data/loaders'
import { dec, fmtDay, normName, todayStr } from '@/lib/format'
import { safeEmbed } from '@/lib/game'
import { go } from '@/lib/router'
import { teamHue, vivid } from '@/lib/teams'
import type { MediaData } from '@/lib/types'
import { useNarrow } from '@/lib/useNarrow'
import styles from './Media.module.css'

// Media: a stage with one goal or goalie at a time and the shot drawn beside it, then highlights packages, then a search
// through every goal of the season
export function MediaPage({ range }: { range: string }) {
  const M = useFile(mediaFile), E = useFile(edgeFile)
  if (M.state === 'loading' || E.state === 'loading') return <Skeleton />
  if (M.state === 'error' || E.state === 'error') return <PageState title="Videorna kunde inte laddas" description="Försök igen om en stund." />
  return <Media M={M.data} E={E.data} want={range} />
}

type Range = 'dag' | 'vecka' | 'sasong' | 'lag'
type List = 'best' | 'dream' | 'long' | 'nights'
const chance = (xg: number) => `${dec(xg * 100, xg < 0.1 ? 1 : 0)} %`
const versus = (v: Video) => `${v.team} mot ${v.opp}`

// Best goals: how hard the chance was (its place among all of them by xG) with a little extra for winners, overtime and goals
// scored short-handed. One per player and at most two per game, so the list stays varied.
function bestOf(goals: GoalVideo[]) {
  const real = goals.filter((g) => !g.shot.en), order = [...real].sort((a, b) => b.shot.xg - a.shot.xg), place = new Map(order.map((g, i) => [g.id, i / Math.max(1, order.length - 1)]))
  const weight = (g: GoalVideo) => place.get(g.id)! * 2 + (g.gwg || g.ot || g.shot.str === 2 ? 0.45 : 0)
  const out: GoalVideo[] = [], perGame: Record<string, number> = {}, who = new Set<string>()
  for (const g of real.sort((a, b) => weight(b) - weight(a))) {
    if ((perGame[g.gid] || 0) >= 2 || who.has(g.name)) continue
    out.push(g); perGame[g.gid] = (perGame[g.gid] || 0) + 1; who.add(g.name)
    if (out.length === 10) break
  }
  return out
}

function Media({ M, E, want }: { M: MediaData; E: Edge; want: string }) {
  const { core, fav } = useData()
  const { goals, nights } = useMemo(() => videosOf(E, M, core), [E, M, core])
  const range: Range = want === 'dag' || want === 'sasong' ? want : want === 'lag' && fav ? 'lag' : 'vecka'
  const [list, setList] = useState<List>('best')
  const lastDay = (goals[0]?.date ?? todayStr()).slice(0, 10), since = new Date(Date.parse(lastDay) - 6 * 864e5).toISOString().slice(0, 10)
  const inRange = (v: { date: string }) => range === 'dag' ? v.date.startsWith(lastDay) : range === 'vecka' ? v.date.slice(0, 10) >= since : true
  const pool = goals.filter((v) => inRange(v) && (range !== 'lag' || v.team === fav)), open = pool.filter((g) => !g.shot.en)
  const shown: Video[] = list === 'best' ? bestOf(pool)
    : list === 'dream' ? [...open].sort((a, b) => a.shot.xg - b.shot.xg).slice(0, 10)
      : list === 'long' ? [...open].sort((a, b) => metres(b.shot) - metres(a.shot)).slice(0, 10)
        : nights.filter((v) => inRange(v) && (range !== 'lag' || v.team === fav)).slice(0, 10)
  const hls = M.highlights.filter((h) => inRange(h) && (range !== 'lag' || h.home === fav || h.away === fav)).slice(0, 12)
  return (
    <>
      <PageHead title="Media"><Seg className="media-tabs" id="media-range" fill swipe label="Visa" value={range} onChange={(r) => go(r === 'vecka' ? '/media' : `/media/${r}`)}
        options={[['dag', 'Matchdag'], ['vecka', 'Vecka'], ['sasong', 'Säsong'], ...(fav ? [['lag', <><TeamBadge code={fav} />{fav}</>] as [Range, React.ReactNode]] : [])]} /></PageHead>
      <Stage key={`${range}|${list}`} videos={shown} list={list} setList={setList} />
      {hls.length > 0 && (
        <Panel title="Matchsammandrag">
          <div className={styles.shorts}>{hls.map((h) => <ClipCard key={h.gid} c={h} title={`${h.home} ${h.hs}–${h.as} ${h.away}`} sub={fmtDay(h.date)} />)}</div>
        </Panel>
      )}
      <Find goals={goals} M={M} />
    </>
  )
}

function Stage({ videos, list, setList }: { videos: Video[]; list: List; setList: (l: List) => void }) {
  const [i, setI] = useState(0)
  const [playing, setPlaying] = useState(false)
  const strip = useRef<HTMLOListElement>(null), narrow = useNarrow()
  const v = videos[i]
  const pick = (k: number) => {
    const next = (k + videos.length) % videos.length, row = strip.current, li = row?.children[next] as HTMLElement | undefined
    setI(next); setPlaying(false)
    if (row && li) row.scrollTo({ left: li.offsetLeft - (row.clientWidth - li.offsetWidth) / 2, top: li.offsetTop - (row.clientHeight - li.offsetHeight) / 2, behavior: 'smooth' })
  }
  const src = v && safeEmbed(v.embed)
  return (
    <>
      <div className={styles.bar}>
        <Seg id="media-list" fill label="Lista" value={list} onChange={setList} options={[['best', 'Bäst'], ['dream', 'Drömmål'], ['long', 'Distans'], ['nights', 'Målvakter']]} />
      </div>
      {!v ? <Empty>Inga målvideor här ännu. De brukar komma någon timme efter slutsignalen.</Empty> : <div className={styles.deck} style={{ '--n': videos.length } as CSSProperties}>
        <section className={styles.stage} style={{ '--tc': vivid(teamHue(v.team)) } as CSSProperties} aria-label={v.name}>
          <div className={styles.screen}>
            {playing && src
              ? <iframe title={v.name} src={src} allow="autoplay; fullscreen; picture-in-picture" allowFullScreen />
              : <button key={v.id} className={styles.poster} onClick={() => setPlaying(true)} aria-label={`Spela ${v.name}`}>
                  {v.thumb && <img src={v.thumb} alt="" />}
                  <span className={styles.play}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4.5v15l12.5-7.5z" /></svg></span>
                </button>}
          </div>
          <div className={styles.panel}>
            <div className={styles.who}>
              {v.pid ? <a href={`/spelare/${encodeURIComponent(v.pid)}`}>{v.name}</a> : <b>{v.name}</b>}
              <a className={styles.meta} href={`/match/${v.gid}`}><TeamBadge code={v.team} />{versus(v)}<span>{fmtDay(v.date)}</span></a>
            </div>
            {!narrow && <div className={styles.ice}><Ice key={v.id} v={v} /></div>}
            <div className={styles.nums}>
              {(v.kind === 'goal'
                ? [[chance(v.shot.xg), 'Chans'], [`${dec(metres(v.shot), 1)} m`, 'Avstånd'], v.score ? [`${v.score[0]}–${v.score[1]}`, v.gwg ? 'Avgörande' : ['Ställning', 'Powerplay', 'Boxplay'][v.shot.str]] : [['5–5', 'PP', 'BP'][v.shot.str], 'Spelläge']]
                : [[String(v.saves), `av ${v.faced} skott`], [`${dec(v.saves / v.faced * 100, 1)} %`, 'Räddade'], [`${v.above > 0 ? '+' : ''}${dec(v.above, 1)}`, 'Mål stoppade']]
              ).map(([big, small]) => <span key={small}><b className="num"><CountUp text={big} dur={700} /></b><small>{small}</small></span>)}
            </div>
            <div className={styles.steps}><b className="num">{i + 1} / {videos.length}</b><span><RoundButton icon="left" label="Föregående" onClick={() => pick(i - 1)} /><RoundButton icon="right" label="Nästa" onClick={() => pick(i + 1)} /></span></div>
          </div>
        </section>
        <div className={styles.side}><ol className={styles.strip} ref={strip}>
          {videos.map((x, k) => (
            <li key={x.id}><button className={styles.thumb} aria-pressed={k === i} onClick={() => pick(k)}>
              {x.thumb && <img src={x.thumb} alt="" loading="lazy" />}<b>{x.name}</b><TeamBadge code={x.team} />
              <small>{x.kind === 'night' ? `${x.saves} räddningar` : list === 'long' ? `${dec(metres(x.shot), 1)} m` : `${chance(x.shot.xg)} chans`}</small>
            </button></li>
          ))}
        </ol></div>
      </div>}
    </>
  )
}

// The shot on the ice: the puck flies from where it was hit into the net, once. For a goalie, every shot of the night lands: saves
// as dots, goals against as rings.
function Ice({ v }: { v: Video }) {
  const reduced = useReducedMotion()
  if (v.kind === 'night') {
    const near = v.shots.filter((s) => s.x > -36 && s.x < 196)
    return (
      <HalfRink label={`${v.saves} räddningar på ${v.faced} skott`}>
        {near.map((s, i) => {
          const p = at(s)
          return <motion.circle key={s.k} {...p} r={s.g ? 6 : 4 + s.xg * 16} fill={s.g ? 'transparent' : '#fff'} stroke="#fff" strokeWidth={s.g ? 3 : 0}
            initial={reduced ? false : { scale: 0 }} animate={{ scale: 1 }} transition={{ delay: 0.25 + i * 0.03, type: 'spring', stiffness: 520, damping: 24 }} />
        })}
      </HalfRink>
    )
  }
  const from = at({ x: Math.min(v.shot.x, 230), y: v.shot.y }), to = { cx: 150, cy: 35 }
  const flight = { delay: 0.55, duration: 0.22 + metres(v.shot) * 0.014, ease: 'linear' as const }
  return (
    <HalfRink depth={Math.max(200, Math.min(240, v.shot.x + 24))} label={`Skottet från ${dec(metres(v.shot), 1)} m`}>
      <motion.line className={styles.trail} x1={from.cx} y1={from.cy} initial={reduced ? false : { x2: from.cx, y2: from.cy }} animate={{ x2: to.cx, y2: to.cy }} transition={flight} />
      <motion.circle {...from} r="9" fill="transparent" stroke="#fff" strokeWidth="3" initial={reduced ? false : { scale: 0 }} animate={{ scale: 1 }} transition={{ delay: 0.2, type: 'spring', stiffness: 420, damping: 20 }} />
      <motion.circle r="7" fill="#fff" initial={reduced ? false : from} animate={to} transition={flight} />
      {!reduced && <motion.circle cx={to.cx} cy={to.cy} fill="none" stroke="#fff" initial={{ r: 8, strokeWidth: 6, opacity: 0 }} animate={{ r: [8, 46], strokeWidth: [6, 0], opacity: [1, 1] }} transition={{ delay: flight.delay + flight.duration, duration: 0.55, ease: 'easeOut' }} />}
    </HalfRink>
  )
}

type What = 'all' | 'pp' | 'sh' | 'en' | 'dream' | 'gwg' | 'hl'
// Search: every goal of the season and every highlights package, by player, goalie or team. Only a first page shows.
function Find({ goals, M }: { goals: GoalVideo[]; M: MediaData }) {
  const { codes, tName } = useData()
  const [q, setQ] = useState('')
  const [team, setTeam] = useState('ALL')
  const [what, setWhat] = useState<What>('all')
  const [sort, setSort] = useState<'new' | 'hard' | 'long'>('new')
  const STEP = useNarrow() ? 6 : 18
  const [n, setN] = useState(STEP)
  const words = normName(q).split(/\s+/).filter(Boolean)
  const hit = (...text: string[]) => { const all = normName(text.join(' ')); return words.every((w) => all.includes(w)) }
  const fits: Record<What, (g: GoalVideo) => boolean> = { all: () => true, pp: (g) => g.shot.str === 1, sh: (g) => g.shot.str === 2, en: (g) => !!g.shot.en, dream: (g) => !g.shot.en && g.shot.xg < 0.04, gwg: (g) => g.gwg, hl: () => false }
  const found = what === 'hl'
    ? M.highlights.filter((h) => (team === 'ALL' || h.home === team || h.away === team) && hit(h.home, h.away, tName(h.home), tName(h.away))).map((h) => ({ id: h.gid, c: h, title: `${h.home} ${h.hs}–${h.as} ${h.away}`, sub: fmtDay(h.date) }))
    : goals.filter((g) => fits[what](g) && (team === 'ALL' || g.team === team) && hit(g.name, g.goalie, g.team, g.opp, tName(g.team), tName(g.opp)))
      .sort((a, b) => sort === 'hard' ? a.shot.xg - b.shot.xg : sort === 'long' ? metres(b.shot) - metres(a.shot) : 0)
      .map((g) => ({ id: g.id, c: g, title: g.name, sub: <>{versus(g)}<span>{sort === 'long' ? `${dec(metres(g.shot), 1)} m` : sort === 'hard' ? `${chance(g.shot.xg)} chans` : fmtDay(g.date)}</span></> }))
  const reset = <T,>(f: (v: T) => void) => (v: T) => { f(v); setN(STEP) }
  return (
    <Panel title={<>Hitta video <small className="faint num">{found.length}</small></>}>
      <div className={styles.find}>
        <SearchField label="Sök" placeholder="Spelare, målvakt eller lag" clearLabel="Rensa sökningen" value={q} onValueChange={reset(setQ)} />
        <Select label="Visa" value={what} onValueChange={(v) => reset(setWhat)(v as What)} options={[{ value: 'all', label: 'Alla mål' }, { value: 'dream', label: 'Drömmål' }, { value: 'gwg', label: 'Matchvinnare' }, { value: 'pp', label: 'Powerplay' }, { value: 'sh', label: 'Boxplay' }, { value: 'en', label: 'Tom kasse' }, { value: 'hl', label: 'Matchsammandrag' }]} />
        <Select label="Lag" value={team} onValueChange={reset(setTeam)} options={[{ value: 'ALL', label: 'Alla lag' }, ...[...codes].sort((a, b) => tName(a).localeCompare(tName(b), 'sv')).map((c) => ({ value: c, label: tName(c) }))]} />
        <Select label="Ordning" value={sort} onValueChange={(v) => reset(setSort)(v as typeof sort)} options={[{ value: 'new', label: 'Senast' }, { value: 'hard', label: 'Svårast' }, { value: 'long', label: 'Längst ifrån' }]} />
      </div>
      {found.length ? <div className={styles.hits}>{found.slice(0, n).map((x) => <ClipCard key={x.id} c={x.c} title={x.title} sub={x.sub} />)}</div> : <Empty>Ingen video matchar sökningen.</Empty>}
      {found.length > n && <button className="more" onClick={() => setN(n + STEP)}>Visa fler</button>}
    </Panel>
  )
}
