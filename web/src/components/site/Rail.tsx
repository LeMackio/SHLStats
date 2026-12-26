import { useData } from '@/data/context'
import { usePath } from '@/lib/router'
import { Icon } from './Icon'

// The places the top menu doesn't have, one press away. A page that is in the top menu doesn't belong here too.
const ITEMS: [string, string, string][] = [
  ['/', 'Hem', 'home'],
  ['/matcher/spelade', 'Resultat', 'list'],
  ['/tabell/odds', 'Odds', 'trophy'],
  ['/nexus/lag', 'Lagens skott', 'target'],
  ['/media', 'Media', 'play'],
]

// Computers: a black rail down the left side with search on top. Icons only; the name shows beside the icon on hover and
// keyboard focus. Narrower windows have no room for it and keep search in the header (look.css, "The rail").
export function Rail({ onSearch }: { onSearch: () => void }) {
  const path = usePath()
  const { fav, tName } = useData()
  const items = fav ? [...ITEMS, [`/lag/${fav}`, tName(fav), 'shield'] as [string, string, string]] : ITEMS
  return (
    <nav className="rail" aria-label="Genvägar">
      <button className="rail-i" aria-label="Sök spelare, lag eller sida" aria-keyshortcuts="Control+K Meta+K /" onClick={onSearch}><Icon name="search" /><span className="rail-t">Sök</span></button>
      {items.map(([to, label, icon]) => (
        <a key={to} className={`rail-i ${path === to ? 'on' : ''}`} href={`#${to}`} aria-label={label} aria-current={path === to ? 'page' : undefined}><Icon name={icon} /><span className="rail-t">{label}</span></a>
      ))}
    </nav>
  )
}
