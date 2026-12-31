import * as DialogPrimitive from '@radix-ui/react-dialog'
import { CalendarDays, ChartColumn, House, Play, Search, Table, Target, Trophy } from 'lucide-react'
import { useCallback, useEffect, useMemo } from 'react'
import { CommandPalette, type CommandItem } from '@/components/arc/command-palette/command-palette'
import arcDialog from '@/components/arc/dialog/dialog.module.css'
import { useData } from '@/data/context'
import { searchHits, useSearchIndex } from '@/data/searchIndex'
import { answers, completion, examples } from '@/lib/ask'
import { POS } from '@/lib/format'
import { go } from '@/lib/router'
import styles from './SearchPalette.module.css'
import { Avatar, TeamBadge } from './TeamBadge'

const icon = { size: 16, strokeWidth: 1.75, 'aria-hidden': true } as const
// Each item's id is the address it opens
const PAGES: CommandItem[] = [
  { id: '/', label: 'Hem', group: 'Sidor', icon: <House {...icon} /> },
  { id: '/matcher', label: 'Matcher', group: 'Sidor', icon: <CalendarDays {...icon} />, keywords: ['schema', 'resultat'] },
  { id: '/tabell', label: 'Tabell', group: 'Sidor', icon: <Table {...icon} />, keywords: ['serietabell'] },
  { id: '/tabell/odds', label: 'Odds', group: 'Sidor', icon: <Trophy {...icon} />, keywords: ['slutspel', 'prognos', 'guld'] },
  { id: '/statistik', label: 'Statistik', group: 'Sidor', icon: <ChartColumn {...icon} />, keywords: ['poängliga', 'målvakter'] },
  { id: '/nexus', label: 'Nexus', group: 'Sidor', icon: <Target {...icon} />, keywords: ['xg', 'skott'] },
  { id: '/media', label: 'Media', group: 'Sidor', icon: <Play {...icon} />, keywords: ['video', 'mål'] },
]

// Search across the site (⌘K, Ctrl K or "/"): players, teams, pages and questions in ordinary words. Tab fills in the rest of a word.
// Arc's command palette in a modal layer with Arc's dialog overlay.
export function SearchPalette({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const D = useData(), { tName } = D
  const index = useSearchIndex()

  // ⌘K / Ctrl K and "/" open it from anywhere ("/" not while typing in a field or with another dialog open)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName || '')
      if (((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') || (e.key === '/' && !typing && !document.querySelector('[role="dialog"]'))) {
        e.preventDefault()
        onOpenChange(true)
      }
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [onOpenChange])

  // Nothing typed: examples of what can be asked. Choosing one types it, so the answer and how to ask for it are both seen
  const start = useMemo(() => examples(D).map((x): CommandItem => ({ id: x, label: x, fill: x, group: 'Prova att söka på', icon: <Search {...icon} /> })), [D])

  // Typed: the answer to a question (lib/ask.ts), then players and teams, then pages
  const search = useCallback((_items: CommandItem[], query: string) => {
    const q = query.trim().toLowerCase()
    if (!q) return start
    const said = answers(query, D, index), own = new Set(said.filter((x) => x.player).map((x) => x.player!.id))
    const found = searchHits(index, query).filter((h) => !own.has(h.id)).map((h): CommandItem => h.type === 't'
      ? { id: `/lag/${h.id}`, label: tName(h.id), description: h.id, group: 'Lag', icon: <TeamBadge code={h.id} /> }
      // Some of last season's players have no position: then just the team
      : { id: `/spelare/${h.id}`, label: h.name, description: POS[h.pos || ''] ? `${h.team} · ${POS[h.pos || '']}` : h.team, group: 'Spelare', icon: <Avatar id={h.id} name={h.name} team={h.team} /> })
    const replies = said.map((x): CommandItem => ({
      id: `${x.id}|${x.path}`, label: x.label, description: x.description, group: 'Svar',
      icon: x.player ? <Avatar id={x.player.id} name={x.player.name} team={x.player.team} /> : x.team ? <TeamBadge code={x.team} /> : undefined,
    }))
    const clubs = found.filter((x) => x.group === 'Lag'), players = found.filter((x) => x.group === 'Spelare')
    // Only a club's name typed: the club first, and its games under it
    return [...(clubs.length ? clubs : []), ...replies, ...players, ...PAGES.filter((p) => q.length > 1 && [p.label, ...(p.keywords || [])].some((w) => w.toLowerCase().startsWith(q)))]
  }, [start, index, D, tName])
  const complete = useCallback((q: string) => completion(q, D, index), [D, index])

  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className={`${arcDialog.overlay} ${arcDialog.keyframes}`} />
        <DialogPrimitive.Content className={styles.content} aria-describedby={undefined}>
          <DialogPrimitive.Title className={styles.hidden}>Sök</DialogPrimitive.Title>
          <CommandPalette items={start} search={search} complete={complete} autoFocus label="Sök" placeholder="Sök eller fråga"
            onClose={() => onOpenChange(false)}
            onSelect={(it) => { onOpenChange(false); go(it.id.split('|').pop()!) }}
            strings={{ results: 'Sökresultat', clear: 'Rensa sökningen', close: 'Stäng sökningen', shortcut: '⌘ K', emptyTitle: 'Inga träffar', emptyHint: 'Prova ett namn, ett lag eller ”nästa match”.', fill: 'Fyll i' }} />
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  )
}
