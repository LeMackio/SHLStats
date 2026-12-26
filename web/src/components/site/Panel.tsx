import { Clock, CloudOff } from 'lucide-react'
import type { ReactNode } from 'react'
import { EmptyState } from '@/components/arc/empty-state/empty-state'

// A card on a page: title row (with an optional round arrow to the page with more), body and optional footer. No
// subtitle: a card whose title and content need explaining gets a clearer title or layout instead.
export function Panel({ title, more, extra, foot, className = '', id, children }: {
  title?: ReactNode
  more?: { href: string; label: string } // the label is the arrow's accessible name and tooltip
  extra?: ReactNode // other controls in the title row (a toggle), which stay there on phones
  foot?: ReactNode
  className?: string
  id?: string
  children: ReactNode
}) {
  return (
    <section className={`panel ${className}`} id={id}>
      {title && (
        <div className="p-head">
          <h2>{title}</h2>
          {extra}
          {more && <ArrowLink {...more} />}
        </div>
      )}
      <div className="p-body">{children}</div>
      {foot && <div className="p-foot">{foot}</div>}
    </section>
  )
}

// The site's round buttons: a thin ring with an icon. The label is required, as the icon is all that shows.
const GLYPH = { open: 'M7 17 17 7M9 7h8v8', left: 'M14.5 6 8.5 12l6 6', right: 'M9.5 6l6 6-6 6' }
const Glyph = ({ icon }: { icon: keyof typeof GLYPH }) => <svg className="ic" viewBox="0 0 24 24" aria-hidden="true"><path d={GLYPH[icon]} /></svg>
export const ArrowLink = ({ href, label }: { href: string; label: string }) => <a className="round" href={href} aria-label={label} title={label}><Glyph icon="open" /></a>
export const RoundButton = ({ icon, label, onClick, disabled }: { icon: 'left' | 'right'; label: string; onClick: () => void; disabled?: boolean }) =>
  <button className="round" type="button" aria-label={label} title={label} disabled={disabled} onClick={onClick}><Glyph icon={icon} /></button>

// While a page loads: the same shapes as what is coming (the header card, then cards with a title and rows), so
// nothing jumps when the content arrives. kind: "profile" for team and player pages, "match" for a game, else a page.
const SkelLine = ({ w, h = 12 }: { w: string; h?: number }) => <span className="skel skel-line" style={{ width: w, height: h }} />
function SkelCard({ rows = 5, i = 0 }: { rows?: number; i?: number }) {
  return (
    <section className="panel skel-panel" aria-hidden="true">
      <div className="skel-head"><SkelLine w="38%" h={16} /><SkelLine w="62%" h={11} /></div>
      {Array.from({ length: rows }, (_, r) => (
        <div key={r} className="skel-row"><span className="skel skel-dot" /><SkelLine w={`${48 + ((r * 17 + i * 11) % 34)}%`} /><SkelLine w="14%" /></div>
      ))}
    </section>
  )
}
export function Skeleton({ kind = 'page' }: { kind?: 'page' | 'profile' | 'match' }) {
  return (
    <div className="skel-page" role="status" aria-label="Laddar">
      {kind === 'profile' && (
        <div className="skel-hero skel-ref" aria-hidden="true">
          <div className="skel-ref-text"><SkelLine w="90px" h={11} /><SkelLine w="min(360px, 70%)" h={38} /><div className="skel-stats">{[0, 1, 2].map((k) => <span key={k}><SkelLine w="52px" h={10} /><SkelLine w="44px" h={28} /></span>)}</div></div>
          <span className="skel skel-mark" />
          <div className="skel-tabs">{[70, 64, 56, 52, 60].map((w, k) => <SkelLine key={k} w={`${w}px`} h={10} />)}</div>
        </div>
      )}
      {kind === 'match' && (
        <div className="skel-hero skel-match" aria-hidden="true">
          <span className="skel skel-badge" /><SkelLine w="120px" h={52} /><span className="skel skel-badge" />
        </div>
      )}
      {kind === 'page' && <SkelLine w="min(280px, 60%)" h={30} />}
      <div className="skel-grid">{[6, 4, 5, 3].map((n, i) => <SkelCard key={i} rows={n} i={i} />)}</div>
    </div>
  )
}

export const Empty = ({ children }: { children: ReactNode }) => <p className="empty-state">{children}</p>

// A whole page or tab with nothing to show (it failed to load, or the data isn't there yet): Arc's empty state in a card
export function PageState({ title, description, icon = 'offline' }: { title: string; description: string; icon?: 'offline' | 'later' }) {
  const glyph = icon === 'later' ? <Clock width={24} height={24} strokeWidth={1.5} /> : <CloudOff width={24} height={24} strokeWidth={1.5} />
  return <section className="panel"><EmptyState title={title} description={description} icon={glyph} /></section>
}
