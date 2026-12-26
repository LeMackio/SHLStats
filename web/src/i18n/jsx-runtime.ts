import type { ElementType, Key } from 'react'
import * as R from 'react/jsx-runtime'
import { isEn, t } from './index'

// React's JSX runtime with one addition: in English, text on its way into an element is translated (see index.ts). Vite uses it
// for the site's own files (jsxImportSource in vite.config.ts), so no text has to be wrapped by hand and none can be forgotten.
// translate="no" leaves an element's own text alone.
export type Props = Record<string, unknown>
const ATTRS = ['title', 'aria-label', 'alt', 'placeholder', 'aria-valuetext', 'data-title', 'label']

const kids = (c: unknown): unknown => {
  if (typeof c === 'string') return t(c)
  if (!Array.isArray(c)) return c
  // Text and numbers next to each other ("Visa alla ", 12) are one phrase
  if (c.length > 1 && c.every((x) => typeof x === 'string' || typeof x === 'number' || x == null || typeof x === 'boolean')) {
    const whole = c.filter((x) => typeof x === 'string' || typeof x === 'number').join(''), out = t(whole)
    if (out !== whole) return out
  }
  return c.map((x) => (typeof x === 'string' ? t(x) : x))
}
// Elements (and wrapped ones such as motion.div), not our own components: those hand their text on to elements
export const translated = (type: unknown, props: Props): Props => {
  if (!isEn() || typeof type === 'function' || props.translate === 'no') return props
  const out = { ...props }
  if (out.children != null) out.children = kids(out.children)
  for (const a of ATTRS) if (typeof out[a] === 'string') out[a] = t(out[a] as string)
  return out
}
export const Fragment = R.Fragment
export const jsx = (type: ElementType, props: Props, key?: Key) => R.jsx(type, translated(type, props), key)
export const jsxs = (type: ElementType, props: Props, key?: Key) => R.jsxs(type, translated(type, props), key)
