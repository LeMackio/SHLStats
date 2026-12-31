// The addresses the page tests open, with a name for the picture and the followed team. Together they show every page and tab.
import { core, played, upcoming } from './site'

const LODIN = 'qUy-2KFsIg5EU', HELLBERG = 'qQ9-06efrwQ9K'
export const PAGES: [name: string, path: string, fav?: string][] = [
  ['hem', '/'], ['hem-follow', '/', 'BIF'],
  ['matcher', '/matcher'], ['tabell', '/tabell', 'DIF'], ['odds', '/tabell/odds', 'DIF'], ['statistik', '/statistik', 'DIF'],
  ['media', '/media'], ['media-sasong', '/media/sasong'], ['nexus', '/nexus'], ['nexus-lag', '/nexus/lag'], ['nexus-duell', '/nexus/duell'], ['nexus-modellen', '/nexus/modellen'],
  ['lag', '/lag/DIF', 'DIF'], ['lag-gul', '/lag/BIF'], ['lag-schema', '/lag/IFB/schema'], ['lag-trupp', '/lag/HV71/trupp'], ['lag-media', '/lag/FBK/media'], ['lag-historia', '/lag/FHC/historik'],
  ['match', `/match/${played('BIF', 'DIF')}`], ['match-spelare', `/match/${played('SAIK', 'BIF')}/spelare`], ['match-handelser', `/match/${played('TIK', 'LHF')}/skott`],
  ['match-moten', `/match/${played('BIF', 'DIF')}/moten`], ['match-video', `/match/${played('BIF', 'DIF')}/video`],
  ['kommande', `/match/${upcoming.id}`], ['kommande-uppstallning', `/match/${upcoming.id}/uppstallning`],
  ['spelare', `/spelare/${LODIN}`], ['spelare-karriar', `/spelare/${LODIN}/karriar`], ['spelare-mal', `/spelare/${LODIN}/mal`], ['malvakt', `/spelare/${HELLBERG}`], ['malvakt-matchlogg', `/spelare/${HELLBERG}/matchlogg`],
  ['nyhet', `/nyheter/${(core as unknown as { news: { id: string }[] }).news[0].id}`], ['saknas', '/finns-inte'],
]
