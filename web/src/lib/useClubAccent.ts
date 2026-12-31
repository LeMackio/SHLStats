import { useLayoutEffect } from 'react'
import { useTheme } from './theme'
import { teamAccent } from './teams'

// Charts and highlights on a team's or a player's page use that club's colour, not the followed team's
export function useClubAccent(code?: string) {
  const { current } = useTheme()
  useLayoutEffect(() => {
    const app = document.getElementById('app'), ta = code ? teamAccent(code) : null
    if (!app || !ta) return
    app.style.setProperty('--accent', ta.accent)
    app.style.setProperty('--accent-ink', ta.ink)
    return () => { app.style.removeProperty('--accent'); app.style.removeProperty('--accent-ink') }
  }, [code, current])
}
