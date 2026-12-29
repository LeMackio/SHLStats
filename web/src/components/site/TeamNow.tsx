import { useEffect, useMemo, useState, type CSSProperties } from 'react'
import { useData } from '@/data/context'
import { liveClock, loadLive, pollLive, type LiveData } from '@/data/live'
import { fmtDay, fmtTime, oddsTxt, pctTxt, todayStr } from '@/lib/format'
import { ordinal } from '@/lib/game'
import { liveTable } from '@/lib/liveTable'
import { teamHue, vivid } from '@/lib/teams'
import { isFinal, isLive, type Game } from '@/lib/types'
import { Form } from './Form'
import { RollNumber } from './RollNumber'
import { Avatar, TeamBadge } from './TeamBadge'
import styles from './TeamNow.module.css'

const dayTxt = (g: Game) => {
  const d = g.start.slice(0, 10), diff = Math.round((Date.parse(d) - Date.parse(todayStr())) / 864e5)
  return diff === 0 ? 'Idag' : diff === 1 ? 'I morgon' : diff === -1 ? 'Igår' : fmtDay(d)
}

// The followed team on Hem, on computers and phones: name, place, points and playoff chance, the last five games, the next game
// with the chance of winning it (or the one being played), the latest result, and the team's top scorers.
export function TeamNow({ f }: { f: string }) {
  const { core, cur, games, tName } = useData()
  const me = useMemo(() => liveTable(core, games), [core, games]).find((r) => r.code === f)
  const mine = (g: Game) => g.home === f || g.away === f
  const live = games.find((g) => isLive(g) && mine(g))
  const next = live || games.find((g) => !isFinal(g) && mine(g))
  const last = games.filter((g) => isFinal(g) && mine(g)).pop()

  // The live clock for a game being played
  const [L, setL] = useState<LiveData | null>(null)
  useEffect(() => {
    if (!live) return
    let off = false
    const stop = pollLive(() => loadLive(live.id).then((x) => { if (!off) setL(x) }), 15000)
    return () => { off = true; stop() }
  }, [live?.id]) // eslint-disable-line react-hooks/exhaustive-deps

  const top = core.seasons[cur].skaters.filter((p) => p.team === f).sort((a, b) => b.pts - a.pts || b.g - a.g).slice(0, 5)
  const row = (g: Game) => {
    const home = g.home === f, opp = home ? g.away : g.home, on = isLive(g), played = isFinal(g)
    return (
      <a key={g.id} className={styles.game} href={`/match/${g.id}`}>
        <TeamBadge code={opp} size="md" />
        <span>
          <b>{tName(opp)}</b>
          <small>{on ? <><i className="live-dot" />{liveClock(L)}</> : <><span>{dayTxt(g)}</span>{!played && <span>{fmtTime(g.start)}</span>}</>}<span>{home ? 'Hemma' : 'Borta'}</span></small>
        </span>
        {on || played ? <span className={`${styles.score} num`}>{home ? `${g.hs ?? 0}–${g.as ?? 0}` : `${g.as ?? 0}–${g.hs ?? 0}`}</span> : g.ph != null && <span className={`${styles.chance} num`}><small>Vinst</small>{pctTxt(home ? g.ph : 1 - g.ph)}</span>}
      </a>
    )
  }
  // The latest result with both teams, the winner in white and the loser stepped back, and what it was for the followed team
  const result = (g: Game) => {
    const home = g.home === f, us = (home ? g.hs : g.as) ?? 0, them = (home ? g.as : g.hs) ?? 0, won = us > them
    return (
      <a key={g.id} className={styles.result} href={`/match/${g.id}`}>
        <small><span>{dayTxt(g)}</span><span>{home ? 'Hemma' : 'Borta'}</span><b className={won ? styles.won : undefined}>{won ? 'Vinst' : 'Förlust'}{(g.ot || g.so) && ' ÖT'}</b></small>
        {[[f, us, won] as const, [home ? g.away : g.home, them, !won] as const].map(([c, n, w]) => (
          <span key={c} className={w ? undefined : styles.lost}><TeamBadge code={c} /><b>{tName(c)}</b><b className="num">{n}</b></span>
        ))}
      </a>
    )
  }
  return (
    <div className={styles.card} style={{ '--tc': vivid(teamHue(f)) } as CSSProperties}>
      <a className={styles.name} href={`/lag/${f}`}>{tName(f)}<TeamBadge code={f} size="xl" /></a>
      {me && (
        <dl className={styles.stand}>
          <div><dt>Placering</dt><dd>{ordinal(me.rank)}</dd></div>
          <div><dt>Poäng</dt><dd><RollNumber id={`tn-${f}`} value={me.pts} /></dd></div>
          <div><dt>Slutspel</dt><dd>{oddsTxt(core.sim[f].top10)}</dd></div>
        </dl>
      )}
      <Form code={f} />
      <div className={styles.split}>
        <div className={styles.games}>{next && row(next)}{last && result(last)}</div>
        <ol className={styles.top}>
          {top.map((p) => <li key={p.id}><a href={`/spelare/${encodeURIComponent(p.id)}`}><Avatar id={p.id} name={p.name} team={f} eager /><b>{p.name}</b><span className="num">{p.pts}</span></a></li>)}
        </ol>
      </div>
    </div>
  )
}
