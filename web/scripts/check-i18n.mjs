// Lists Swedish text in the code that has no English in src/i18n/en.ts, and English that no longer belongs to anything.
//   npm run i18n          fails when something is missing
//   npm run i18n -- all   prints everything it finds
import { readdirSync, readFileSync } from 'node:fs'
import { join, relative } from 'node:path'
import ts from 'typescript'

const root = new URL('../src/', import.meta.url).pathname.replace(/^\/([A-Z]:)/, '$1')
const files = readdirSync(root, { recursive: true }).map(String).map((f) => f.replaceAll('\\', '/'))
  .filter((f) => /\.tsx?$/.test(f) && !/^((dev|i18n|components\/(arc|ui))\/|lib\/(logo|push|appHooks|teams)|data\/context)/.test(f))
const SKIP_ATTR = /^(className|id|key|href|src|d|viewBox|transform|style|role|type|kind|size|target|rel|allow|name|points|sizes|k|icon|groupKey|base|mode|variant|fill|stroke|textAnchor|clipPath|preserveAspectRatio)$|^data-(?!title)/
const SKIP_CALL = /^(t|pick|matchMedia|querySelector(All)?|closest|getItem|setItem|addEventListener|removeEventListener|startsWith|includes|split|replace|replaceAll|setProperty|getElementById|import|test|join|localeCompare|get|set|has|dataUrl|cachedJson|createElement|Error|go|padStart|toLocaleString|toLocaleDateString)$/
const swedish = (s) => /[a-zåäö]{2}/i.test(s) && !/^[a-z0-9_-]+$/.test(s) && !/^(#|\/|\.|https?:|var\(|cubic-bezier\(|input, |M-?\d|<|rgba?\()|[;{}<>]|\bvar\(--|\bpx\b|^\([a-z-]+:|^[A-Z0-9_-]+$|^[a-z]+[A-Z]\w*$|^[a-z-]+ [a-z-]+(-[a-z-]+)+|^\[|^(transform|translate3d|span|min|lag\/|xMid|path,|image\/|about:|not an|tt\||Control|Source|Europe|sv-SE|\$)|^(Svenska|English|BkS|Saves)$/.test(s)
const found = new Map()
const add = (s, file, node, src) => {
  const text = s.replace(/\s+/g, ' ').trim()
  if (text && !/^[·,(\s]*$/.test(text) && swedish(text.replace(/\{\w+\}/g, ''))) found.set(text, found.get(text) ?? `${file}:${src.getLineAndCharacterOfPosition(node.getStart()).line + 1}`)
}
const NAMES = 'abcdefgh'

for (const f of files) {
  const src = ts.createSourceFile(f, readFileSync(join(root, f), 'utf8'), ts.ScriptTarget.Latest, true, f.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS)
  const visit = (n) => {
    if (ts.isVariableDeclaration(n) && n.name.getText() === 'OFFENCE') return // penalties have English names
    if (ts.isImportDeclaration(n) || ts.isTypeNode(n) || ts.isInterfaceDeclaration(n) || ts.isTypeAliasDeclaration(n)) return
    if (ts.isJsxAttribute(n) && SKIP_ATTR.test(n.name.getText())) return
    if (ts.isCallExpression(n) && SKIP_CALL.test((ts.isPropertyAccessExpression(n.expression) ? n.expression.name : n.expression).getText())) {
      if (!/^(t|pick)$/.test(n.expression.getText())) n.expression.forEachChild(visit), n.arguments.forEach((a) => { if (!ts.isStringLiteralLike(a) && !ts.isTemplateExpression(a)) visit(a) })
      return
    }
    if (ts.isBinaryExpression(n) && /^[!=]==?$/.test(n.operatorToken.getText())) { if (!ts.isStringLiteralLike(n.left)) visit(n.left); if (!ts.isStringLiteralLike(n.right)) visit(n.right); return }
    // Text and values side by side are looked up as one phrase (as the runtime does)
    if (ts.isJsxElement(n) && n.children.length > 1 && n.children.some((c) => ts.isJsxText(c) && swedish(c.text.trim())) && n.children.every((c) => ts.isJsxText(c) || ts.isJsxExpression(c) && c.expression && !/</.test(c.getText()))) {
      let i = 0
      add(n.children.map((c) => (ts.isJsxText(c) ? c.text : `{${NAMES[i++]}}`)).join(''), f, n, src)
      n.openingElement.forEachChild(visit)
      n.children.forEach((c) => { if (!ts.isJsxText(c)) visit(c) })
      return
    }
    if (ts.isJsxText(n)) add(n.text, f, n, src)
    else if (ts.isStringLiteralLike(n) && !ts.isPropertyAssignment(n.parent)) add(n.text, f, n, src)
    else if (ts.isStringLiteralLike(n) && ts.isPropertyAssignment(n.parent) && n.parent.initializer === n && !SKIP_ATTR.test(n.parent.name.getText())) add(n.text, f, n, src)
    else if (ts.isTemplateExpression(n)) add(n.head.text + n.templateSpans.map((s, i) => `{${NAMES[i]}}${s.literal.text}`).join(''), f, n, src)
    n.forEachChild(visit)
  }
  visit(src)
}

if (process.argv.includes('all')) { for (const [k, w] of found) console.log(`${w}\t${k}`); process.exit() }
const en = ts.transpileModule(readFileSync(join(root, 'i18n/en.ts'), 'utf8'), { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText
const { WORDS, PATTERNS, SAME } = await import(`data:text/javascript;base64,${Buffer.from(en).toString('base64')}`)
// The same lookup as in index.ts, with a number in place of each value
const shape = (s) => s.replace(/\{\w+\}/g, '{}')
const same = new Set(SAME.map(shape)), words = new Set(Object.keys(WORDS))
const patterns = Object.keys(PATTERNS).map((p) => new RegExp(`^${p.replace(/[.*+?^$()|[\]\\]/g, '\\$&').replace(/\{(\w+)\}/g, '(?<$1>.+?)').replace(/\(\?<(n\d?)>\.\+\?\)/g, '(?<$1>[\\d.,:/+−– -]+)')}$`))
const ok = (raw) => {
  if (!swedish(raw.replace(/\{\w+\}/g, '')) || same.has(shape(raw))) return true
  const s = raw.replace(/^· | ·$/g, '').replace(/\{\w+\}/g, '7').trim()
  if (words.has(s) || words.has(s[0].toLowerCase() + s.slice(1)) || words.has(s[0].toUpperCase() + s.slice(1)) || same.has(s) || same.has(s.replaceAll('7', '{}'))) return true
  for (const re of patterns) { const m = re.exec(s); if (m) return Object.values(m.groups ?? {}).every(ok) }
  return s.includes(' · ') && s.split(' · ').every(ok)
}
const missing = [...found].filter(([k]) => !ok(k))
for (const [k, w] of missing) console.log(`${w}\t${k}`)
console.log(missing.length ? `\n${missing.length} texts have no English. Add them to src/i18n/en.ts (or to SAME when they are the same in English).` : `All ${found.size} texts have English.`)
process.exit(missing.length ? 1 : 0)
