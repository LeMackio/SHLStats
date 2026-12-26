// The SHLstats logo, drawn from the owner's artwork. Everything that shows it reads it from here: the header and the footer (Logo.tsx),
// the tab and app icons (scripts/icons.mjs) and the link previews (../../../pages.mjs).
export const LOGO_BOX = '19 19 962 432'

// The striped S, as three lines from the outside in at its top. `w` is how wide it is: 584 in the logo, 207 on its own (a square).
export const stripes = (w = 584) => {
  const right = 19 + w, a = 85.5, b = right - 66.5
  const line = (top: number, r1: number, r2: number) => `M${right} ${top}H${a}a${r1} ${r1} 0 0 0 0 ${r1 * 2}H${b}a${r2} ${r2} 0 0 1 0 ${r2 * 2}H19`
  return [line(28, 57.75, 16), line(49, 36.9, 36.9), line(70, 16, 57.75)]
}
const S = 'M193 244H81A62 62 0 0 0 19 306V321A53 53 0 0 0 72 374H112.5a11.5 11.5 0 0 1 0 23H19V451H130A63 63 0 0 0 193 388V373A53 53 0 0 0 140 320H99a11 11 0 0 1 0-22H193Z'
const T = 'M207 244H388V298H332V451H263V298H207Z'
const move = (d: string, by: number) => { // only the letters above: absolute x in M, H and the end of A
  return d.replace(/([MA])([^A-Za-z]+)|H([\d.]+)/g, (_, k, args, h) => {
    if (h) return `H${+h + by}`
    const v = args.trim().split(/ /).map(Number), i = k === 'M' ? 0 : 5
    v[i] += by
    return k + v.join(' ')
  })
}
export const LETTERS = [
  'M617 19H686V96H744V19H813V226H744V150H686V226H617Z', 'M826 19H895V172H981V226H826Z',
  S, T, 'M402 451V306A62 62 0 0 1 464 244H536A62 62 0 0 1 598 306V451H529V407H471V451ZM483 298a12 12 0 0 0-12 12V350a12 12 0 0 0 12 12H517a12 12 0 0 0 12-12V310a12 12 0 0 0-12-12Z',
  move(T, 405), move(S, 788),
].join('')

// The stripes from the outside in; the last one has the letters' colour
export const LOGO_DARK = ['#5d5b56', '#a5a29a', '#f6f1e1']
const lines = (w: number, c: string[]) => stripes(w).map((d, i) => `<path d="${d}" fill="none" stroke="${c[i]}" stroke-width="17.7"/>`).join('')
export const logoArt = (c = LOGO_DARK) => `${lines(584, c)}<path fill="${c[2]}" fill-rule="evenodd" d="${LETTERS}"/>`
export const markArt = (c = LOGO_DARK) => lines(207, c) // in a box of 207 from 19,19
