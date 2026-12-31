import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'

export const snapshot = JSON.parse(gunzipSync(readFileSync(new URL('../fixtures/site.json.gz', import.meta.url))).toString())
export const data = (file) => JSON.parse(snapshot.files[file])
