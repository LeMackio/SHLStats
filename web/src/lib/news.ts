import { pick } from '@/i18n'
import type { InEnglish } from './types'

// A news item in the page's language. english.shl.se has the SHL's stories; the clubs' own news is only in Swedish.
export const newsText = <T extends { title: string; en?: InEnglish }>(n: T) => ({ ...n, lang: 'sv', ...(n.en && pick(null, { ...n.en, lang: 'en' })) })
