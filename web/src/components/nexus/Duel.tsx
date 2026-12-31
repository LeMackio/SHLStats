import type { CSSProperties } from 'react'
import { Select } from '@/components/arc/select/select'
import { Cmp, CmpRow } from '@/components/match/MatchParts'
import { CountUp } from '@/components/site/CountUp'
import { Panel, RoundButton } from '@/components/site/Panel'
import { Surface, TeamBadge } from '@/components/site/TeamBadge'
import { useData } from '@/data/context'
import type { Edge } from '@/data/edge'
import { dec, sum } from '@/lib/format'
import { expectedGoals } from '@/lib/match'
import { useKeptState } from '@/lib/pageState'
import { pairColors, pairFills } from '@/lib/teams'
import styles from './Nexus.module.css'

const pois = (l: number) => { const o: number[] = []; let p = Math.exp(-l); for (let k = 0; k <= 10; k++) { o.push(p); p *= l / (k + 1) } return o }

// Any two teams against each other at the first one's rink: the chance of winning, every score's chance, and the numbers behind
export function Duel({ E }: { E: Edge }) {
  const { core, codes, fav, tName } = useData()
  const first = fav && codes.includes(fav) ? fav : core.standings[0].code
  const [pair, setPair] = useKeptState<[string, string]>('nx-duel', () => [first, core.standings.find((r) => r.code !== first)!.code])
  const [h, a] = pair, [lh, la] = expectedGoals(core.model, h, a), ph = pois(lh), pa = pois(la)
  const at = (test: (i: number, j: number) => boolean) => sum(ph.flatMap((x, i) => pa.map((y, j) => (test(i, j) ? x * y : 0))))
  const win = at((i, j) => i > j), draw = at((i, j) => i === j), loss = at((i, j) => i < j), all = win + draw + loss, total = (win + draw * lh / (lh + la)) / all
  const [hb, ab] = pairFills(h, a), [hc, ac] = pairColors(h, a), top = Math.max(...ph.slice(0, 7).flatMap((x) => pa.slice(0, 7).map((y) => x * y)))
  const opts = [...codes].sort((x, y) => tName(x).localeCompare(tName(y), 'sv')).map((c) => ({ value: c, label: tName(c) }))
  const T = (c: string) => core.teamStats[c] || ({} as Record<string, number>), X = (c: string) => E.teams[c] || [], S = (c: string) => core.standings.find((r) => r.code === c)!
  const row = (label: string, f: (c: string) => number, digits = 2, lowerBetter = false) => { const x = f(h) || 0, y = f(a) || 0; return <CmpRow key={label} label={label} h={dec(x, digits)} a={dec(y, digits)} hv={x} av={y} lowerBetter={lowerBetter} /> }
  const half = (c: string, p: number, l: number, bg: string) => (
    <Surface.Provider value={bg}><div className={styles.half} style={{ '--tc': bg } as CSSProperties}><span><TeamBadge code={c} size="lg" />{tName(c)}</span><b className="num"><CountUp text={`${Math.round(p * 100)} %`} dur={500} /></b><small>{dec(l, 2)} förväntade mål</small></div></Surface.Provider>
  )
  return (
    <>
      <Panel>
        <div className={styles.pick}>
          <Select label="Hemmalag" value={h} onValueChange={(v) => setPair([v, v === a ? h : a])} options={opts} />
          <RoundButton icon="swap" label="Byt plats" onClick={() => setPair([a, h])} />
          <Select label="Bortalag" value={a} onValueChange={(v) => setPair([v === h ? a : h, v])} options={opts} />
        </div>
      </Panel>
      <section className={styles.versus} aria-label="Vinstchans">{half(h, total, lh, hb)}{half(a, 1 - total, la, ab)}</section>
      <div className="ov-row r-two">
        <Panel title="Resultatens chans">
          <div className={styles.matrix}>
            <span className={styles.ax} />{pa.slice(0, 7).map((_, j) => <span key={j} className={styles.ax}>{j}</span>)}
            {ph.slice(0, 7).flatMap((x, i) => [<span key={`r${i}`} className={styles.ax}>{i}</span>, ...pa.slice(0, 7).map((y, j) => {
              const p = x * y
              return <span key={`${i}-${j}`} className={p === top ? styles.top : undefined} title={`${i}–${j}: ${dec(p * 100, 1)} %`} style={{ background: `color-mix(in oklab, ${i > j ? hc : i < j ? ac : 'var(--muted)'} ${Math.round(8 + p / top * 62)}%, var(--tile))` }}>{p >= 0.005 ? dec(p * 100, p < 0.095 ? 1 : 0) : ''}</span>
            })])}
          </div>
          <div className={styles.big} style={{ margin: '14px 0 0' }}><span><b className="num">{Math.round(win / all * 100)} %</b><small>{h} på 60 min</small></span><span><b className="num">{Math.round(draw / all * 100)} %</b><small>Övertid</small></span><span><b className="num">{Math.round(loss / all * 100)} %</b><small>{a} på 60 min</small></span></div>
        </Panel>
        <Panel title="Siffrorna bakom">
          <Cmp home={h} away={a}>
            {row('Poäng per match', (c) => S(c).pts / Math.max(1, S(c).gp))}
            {row('Mål per match', (c) => S(c).gf / S(c).gp)}{row('Insläppta per match', (c) => S(c).ga / S(c).gp, 2, true)}
            {row('xG per match', (c) => X(c)[3] / X(c)[0])}{row('xG mot per match', (c) => X(c)[6] / X(c)[0], 2, true)}
            {row('Farliga skott per match', (c) => X(c)[7] / X(c)[0], 1)}{row('Farliga skott mot per match', (c) => X(c)[8] / X(c)[0], 1, true)}
            {row('Powerplay %', (c) => T(c).ppg / T(c).ppo * 100, 1)}{row('Boxplay %', (c) => (1 - T(c).ppga / T(c).pko) * 100, 1)}
            {row('Tekningar %', (c) => T(c).fow / (T(c).fow + T(c).fol) * 100, 1)}{row('Tacklingar per match', (c) => T(c).hits / T(c).gp, 1)}{row('Utvisningsminuter per match', (c) => T(c).pim / T(c).gp, 1, true)}
          </Cmp>
        </Panel>
      </div>
    </>
  )
}
