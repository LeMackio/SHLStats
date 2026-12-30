import { useSyncExternalStore } from 'react'

// Phones (below 700 px) get their own layouts.
// Components re-render when the window crosses the breakpoint.
const subscribe = (cb: () => void) => {
  window.addEventListener('resize', cb)
  return () => window.removeEventListener('resize', cb)
}

// Wide enough for two of something side by side
export const useWide = (min: number) => useSyncExternalStore(subscribe, () => window.innerWidth >= min)
export const useNarrow = () => useSyncExternalStore(subscribe, () => window.innerWidth < 700)
