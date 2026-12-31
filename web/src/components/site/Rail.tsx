import { useData } from '@/data/context'
import { navKey, segOf } from '@/lib/router'
import { onCard } from '@/lib/teams'
import { Icon } from './Icon'
import { Surface, TeamBadge } from './TeamBadge'

// The pages, in the same order as the phone menu
const ITEMS: [string, string, string][] = [
  ['', 'Hem', 'home'],
  ['matcher', 'Matcher', 'calendar'],
  ['statistik', 'Statistik', 'chart'],
  ['tabell', 'Tabell', 'table'],
  ['nexus', 'Nexus', 'target'], // not in the phone menu while it's a beta
  ['media', 'Media', 'play'],
]

// Computers: the site's menu, a black rail down the left side with search on top and your team last. Icons only; the name
// shows beside the icon on hover and keyboard focus. Your team's own pages light up the team, not Tabell.
export function Rail({ path, onSearch }: { path: string; onSearch: () => void }) {
  const { fav, teams, tName } = useData()
  const onTeam = !!fav && path.split('/')[1] === 'lag' && path.split('/')[2] === fav
  const active = onTeam ? 'team' : navKey(segOf(path))
  const link = (key: string, to: string, label: string, icon: React.ReactNode) => (
    <a key={key} className={`rail-i ${active === key ? 'on' : ''}`} href={`/${to}`} aria-label={label} aria-current={active === key ? 'page' : undefined}>{icon}<span className="rail-t">{label}</span></a>
  )
  return (
    <nav className="rail" aria-label="Sidor">
      <button className="rail-i" aria-label="Sök spelare, lag eller sida" aria-keyshortcuts="Control+K Meta+K /" onClick={onSearch}><Icon name="search" /><span className="rail-t">Sök</span></button>
      {ITEMS.map(([key, label, icon]) => link(key, key, label, <Icon name={icon} />))}
      {fav && teams[fav] && link('team', `lag/${fav}`, tName(fav), <Surface.Provider value={onTeam ? onCard(fav) : null}><TeamBadge code={fav} /></Surface.Provider>)}
    </nav>
  )
}
