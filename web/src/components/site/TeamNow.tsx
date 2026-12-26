import { useEffect, useMemo, useState } from 'react'
import { useData } from '@/data/context'
import { liveClock, loadLive, pollLive, type LiveData } from '@/data/live'
import { Tv } from './Tv'
import { fmtDay, fmtTime, todayStr } from '@/lib/format'
import { liveTable } from '@/lib/liveTable'
import { lum, tColor } from '@/lib/teams'
import { isFinal, isLive, type Game } from '@/lib/types'
import { Avatar, TeamBadge } from './TeamBadge'
import styles from './TeamNow.module.css'

const whenTxt = (g: Game) => {
  const d = g.start.slice(0, 10), diff = Math.round((Date.parse(d) - Date.parse(todayStr())) / 864e5)
  const day = diff === 0 ? 'Idag' : diff === 1 ? 'I morgon' : fmtDay(d)
  return `${cap(day)} ${fmtTime(g.start)}`
}
const cap = (s: string) => s[0].toUpperCase() + s.slice(1)

// The followed team's card at the top of Hem (computers): the club-colour bar with the form over the last five games,
// then the next game (or the game being played), the latest result and the team's top three in points. No labels: each row's date, score and chips say
// what it is. The team header links to the team page, where the team can also be unfollowed.
export function TeamNow({ f }: { f: string }) {
  const { core, cur, games, tName, teams } = useData()
  const table = useMemo(() => liveTable(core, games), [core, games])
  const me = table.find((r) => r.code === f)!
  const mine = (g: Game) => g.home === f || g.away === f
  const live = games.find((g) => isLive(g) && mine(g))
  const next = games.find((g) => !isFinal(g) && !isLive(g) && mine(g))
  const played = games.filter((g) => isFinal(g) && mine(g))
  const last = played[played.length - 1]
  const five = played.slice(-5)

  // The live clock for a game being played
  const [L, setL] = useState<LiveData | null>(null)
  useEffect(() => {
    if (!live) return
    let off = false
    const stop = pollLive(() => loadLive(live.id).then((x) => { if (!off) setL(x) }), 15000)
    return () => { off = true; stop() }
  }, [live?.id]) // eslint-disable-line react-hooks/exhaustive-deps

  const side = (g: Game) => {
    const home = g.home === f
    return { home, opp: home ? g.away : g.home, us: (home ? g.hs : g.as) ?? 0, them: (home ? g.as : g.hs) ?? 0 }
  }
  const game = live || next
  const top = core.seasons[cur].skaters.filter((p) => p.team === f).sort((a, b) => b.pts - a.pts || b.g - a.g).slice(0, 3)
  const G = game && side(game)
  const R = last && side(last)
  // Form: the last five results, in the club-colour bar
  const form = five.map((g) => { const s = side(g); return { g, won: s.us > s.them, extra: !!(g.ot || g.so), us: s.us, them: s.them } })

  return (
    <div className={`mday-side mts ${styles.card}`} style={{ '--tc': tColor(f), '--tt': lum(tColor(f)) > 0.5 ? '#10151c' : '#ffffff' } as React.CSSProperties}>
      <div className="mts-hero">
        {teams[f]?.logo && <img className="mts-logo" src={teams[f].logo} alt="" />}
        {/* The name's link covers the whole bar; the form squares sit above it as their own links */}
        <a className="mts-name tc-cover" href={`#/lag/${f}`} style={{ '--n': tName(f).length } as React.CSSProperties}>{tName(f)}</a>
        <span className="mts-pos"><span className="mts-rank">{me.rank}</span>{me.pts} poäng</span>
        {form.length > 0 && (
          <div className="tc-sqs">
            {form.map((x) => (
              <a key={x.g.id} href={`#/match/${x.g.id}`} className={`tc-sq ${x.won ? 'w' : 'l'}`} title={`${x.us}–${x.them}${x.extra ? ' efter övertid' : ''}`}>{x.won ? 'V' : 'F'}</a>
            ))}
          </div>
        )}
      </div>
      <div className={styles.body}>
        {game && G && (
          <a className={styles.row} href={`#/match/${game.id}`}>
            <span className={styles.label}>{live ? <><i className="live-dot" />{liveClock(L)}</> : whenTxt(game)}</span>
            <span className={styles.line}>
              <TeamBadge code={G.opp} size="md" />
              <span className={styles.main}><b>{tName(G.opp)}</b><small>{G.home ? 'Hemma' : 'Borta'}</small></span>
              {live && <b className={`${styles.big} num`}>{G.us}–{G.them}</b>}
              {!live && <Tv g={game} />}
            </span>
          </a>
        )}
        {last && R && (
          <a className={styles.row} href={`#/match/${last.id}`}>
            <span className={styles.label}>{cap(fmtDay(last.start))}</span>
            <span className={styles.line}>
              <TeamBadge code={R.opp} size="md" />
              <span className={styles.main}><b>{tName(R.opp)}</b><small>{R.home ? 'Hemma' : 'Borta'}</small></span>
              <span className={styles.result}>
                <span className={`${styles.res} ${R.us > R.them ? styles.w : styles.l}`}>{R.us > R.them ? 'V' : 'F'}</span>
                <b className={`${styles.big} num`}>{R.us}–{R.them}</b>
                {last.ot || last.so ? <small>{last.so ? 'str' : 'ÖT'}</small> : null}
              </span>
            </span>
          </a>
        )}
        {top.length > 0 && (
          <ol className={`tc-top ${styles.top}`}>
            {top.map((p) => (
              <li key={p.id}>
                <a className="tc-p" href={`#/spelare/${encodeURIComponent(p.id)}`}>
                  <Avatar id={p.id} name={p.name} team={f} eager />
                  <span className="tc-who"><span className="tc-nm"><b>{p.name}</b></span></span>
                  <span className="tc-pts num">{p.pts}</span>
                </a>
              </li>
            ))}
          </ol>
        )}
      </div>
    </div>
  )
}
