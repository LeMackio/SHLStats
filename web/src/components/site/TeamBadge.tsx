import { createContext, useContext, useState } from 'react'
import { useData } from '@/data/context'
import { initials } from '@/lib/format'
import { needsRim, TC, tColor } from '@/lib/teams'

// The club colour the badges inside lie on: one that would sink into it gets a thin white outline
export const Surface = createContext<string | null>(null)

// Team badge: the club logo, or the code on the club colour when there is no logo (or it fails to load)
export function TeamBadge({ code, size = '' }: { code: string; size?: '' | 'md' | 'lg' | 'xl' }) {
  const { teams, tName } = useData()
  const [broken, setBroken] = useState(false), on = useContext(Surface)
  const [bg, fg] = TC[code] || ['#5b6b7e', '#fff']
  const logo = !broken && teams[code]?.logo
  return (
    <span className={`tb ${size} ${logo ? 'logo' : ''} ${on && needsRim(code, on) ? 'rim' : ''}`} style={{ '--tc': bg, '--tt': fg } as React.CSSProperties} title={tName(code)}>
      <span className="tb-t">{code}</span>
      {logo && <img src={logo} alt="" loading="lazy" onError={() => setBroken(true)} />}
    </span>
  )
}

export function TeamLink({ code, name = false, size = '' }: { code: string; name?: boolean; size?: '' | 'md' | 'lg' | 'xl' }) {
  return (
    <a className="teamlink" href={`/lag/${encodeURIComponent(code)}`}>
      <TeamBadge code={code} size={size} />
      {name && <TeamName code={code} />}
    </a>
  )
}

// A team's name, or its code on phones inside an element with the class "codes" (tables that would not fit otherwise)
export function TeamName({ code }: { code: string }) {
  const { tName } = useData()
  return <><span className="tm-name">{tName(code)}</span><span className="tm-code">{code}</span></>
}

export const PlayerLink = ({ id, name }: { id?: string | null; name: string }) =>
  id ? <a href={`/spelare/${encodeURIComponent(id)}`}>{name}</a> : <>{name}</>

// Small round headshot on a team-tinted disc; the initials show when there is no photo or it fails to load
export function Avatar({ id, name, team, size = '', eager = false }: { id?: string | null; name: string; team: string; size?: '' | 'md'; eager?: boolean }) {
  const { headshots } = useData()
  const [state, setState] = useState<'loading' | 'in' | 'broken'>('loading')
  const h = id ? headshots[id] : undefined
  const ini = initials(name)
  return (
    <span className={`av ${size}`} style={{ '--tc': tColor(team) } as React.CSSProperties} data-ini={ini}>
      {h && state !== 'broken'
        ? <img src={h[0]} alt="" loading={eager ? undefined : 'lazy'} className={state === 'in' ? 'in' : undefined} onLoad={() => setState('in')} onError={() => setState('broken')} />
        : ini}
    </span>
  )
}
