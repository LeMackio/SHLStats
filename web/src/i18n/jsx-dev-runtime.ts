import * as R from 'react/jsx-dev-runtime'
import { translated, type Props } from './jsx-runtime'

// While developing: the same as jsx-runtime.ts, through React's development version so its warnings keep their file and line
const dev = (R as unknown as { jsxDEV: (...a: unknown[]) => unknown }).jsxDEV
export { Fragment } from './jsx-runtime'
export const jsxDEV = (type: unknown, props: Props, ...rest: unknown[]) => dev(type, translated(type, props), ...rest)
