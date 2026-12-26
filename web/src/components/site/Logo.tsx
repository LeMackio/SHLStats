import { LETTERS, LOGO_BOX, stripes } from '@/lib/logo'

// The logo in the page's colours (--logo-1 to --logo-3 in brand.css); its height is set where it is used
export function Logo() {
  return (
    <svg className="logo" viewBox={LOGO_BOX} aria-hidden="true" focusable="false">
      {stripes().map((d, i) => <path key={d} d={d} fill="none" strokeWidth="17.7" style={{ stroke: `var(--logo-${i + 1})` }} />)}
      <path d={LETTERS} fillRule="evenodd" />
    </svg>
  )
}
