import { isFinal, type Game } from '@/lib/types'

// Where a game is shown. TV4 has the rights to every SHL game; if that changes, this is the only place to edit.
const TV = { name: 'TV4 Play', href: 'https://www.tv4play.se/kategorier/shl' }
const TvIcon = () => <svg className="ic" viewBox="0 0 24 24" aria-hidden="true"><path className="i-tilt" d="m8 3 4 4 4-4" /><rect x="3" y="7" width="18" height="12.5" rx="3" /><path className="i-nudge" d="M10.5 10.8v5l4-2.5z" /></svg>

// A small mark on a game that isn't over. Inside a row that is a link already it is only text, otherwise it opens the service.
export function Tv({ g, link = false }: { g: Game; link?: boolean }) {
  if (isFinal(g)) return null
  const body = <><TvIcon />{TV.name}</>
  return link
    ? <a className="tv" href={TV.href} target="_blank" rel="noreferrer" aria-label={`Se matchen på ${TV.name}`}>{body}</a>
    : <span className="tv" title={`Visas på ${TV.name}`}>{body}</span>
}
