import { useMemo, useState } from 'react'
import { Fit } from '@/components/charts/Fit'
import { at, HalfRink } from '@/components/site/HalfRink'
import { Panel } from '@/components/site/Panel'
import { metres, type Edge, type Shot } from '@/data/edge'
import { locale } from '@/i18n'
import { dec, sum } from '@/lib/format'
import styles from './Nexus.module.css'

type Extra = 'Retur' | 'Powerplay' | 'Boxplay' | 'Övertid'
const EXTRAS: Extra[] = ['Retur', 'Powerplay', 'Boxplay', 'Övertid']
const angle = (s: { x: number; y: number }) => Math.atan2(Math.abs(s.y), Math.max(1, s.x))

// The model's own sums, from its published weights. Its constant isn't in the file, but every even-strength shot's xG gives it
// away: the median over them is the constant.
function useModel(E: Edge, shots: Shot[]) {
  return useMemo(() => {
    const w = Object.fromEntries(E.model.coef.map((c) => [c.name, c.weight]))
    const place = (s: { x: number; y: number }) => { const d = metres(s); return (w['Avstånd'] ?? 0) * d + (w['Avstånd²'] ?? 0) * d * d / 100 + (w.Vinkel ?? 0) * angle(s) }
    const rest = shots.filter((s) => !s.en && !s.str && s.x > 0 && s.xg > 0.01 && s.xg < 0.9).map((s) => Math.log(s.xg / (1 - s.xg)) - place(s)).sort((a, b) => a - b)
    const base = rest[Math.floor(rest.length / 2)] ?? 0
    return { w, xg: (s: { x: number; y: number }, on: Extra[]) => 1 / (1 + Math.exp(-(base + place(s) + sum(on.map((k) => w[k] ?? 0))))) }
  }, [E, shots])
}

export function ModelTab({ E, shots }: { E: Edge; shots: Shot[] }) {
  const M = E.model, m = useModel(E, shots), num = (v: number) => v.toLocaleString(locale(), { maximumFractionDigits: 0 })
  const times = (v: number) => `× ${dec(Math.exp(v), 2)}`
  const far = m.xg({ x: 100, y: 0 }, []) / m.xg({ x: 50, y: 0 }, []), side = m.xg({ x: 57, y: 57 }, []) / m.xg({ x: 80, y: 0 }, [])
  const L = E.league, zone = (label: string, [n, g]: [number, number]) => <tr key={label}><td className="l">{label}</td><td>{num(n)}</td><td>{g}</td><td className="hl">{n ? dec((1 - g / n) * 100, 1) : '–'}</td></tr>
  return (
    <>
      <Panel title="Räkna xG själv"><Calculator model={m} /></Panel>
      <div className="ov-row r-two">
        <Panel title="Stämmer modellen?"><div>
          <div className={styles.big}><span><b className="num">{num(M.shots)}</b><small>skott i träningen</small></span><span><b className="num">{dec(M.auc, 3)}</b><small title="Hur ofta modellen ger ett mål högre chans än en räddning. 0,5 är slumpen, 1 är perfekt">AUC</small></span><span><b className="num">{dec((1 - M.logLoss / M.baseline) * 100, 1)} %</b><small title="Hur mycket lägre felet (log loss) är än om alla skott fick samma chans">bättre än snittet</small></span></div>
          <Calibration shots={shots} />
        </div></Panel>
        <Panel title="Vad väger tyngst?">
          <table className="t"><thead><tr><th className="l">Faktor</th><th title="Hur mycket faktorn ändrar oddsen för mål">Odds</th></tr></thead><tbody>
            {EXTRAS.filter((k) => m.w[k] != null).sort((a, b) => m.w[b] - m.w[a]).map((k) => <tr key={k}><td className="l">{k}</td><td className="hl">{times(m.w[k])}</td></tr>)}
            <tr><td className="l">Från 5 till 10 meter</td><td className="hl">× {dec(far, 2)}</td></tr><tr><td className="l">Från rakt framför till 45 graders vinkel</td><td className="hl">× {dec(side, 2)}</td></tr>
          </tbody></table>
          <table className="t" style={{ marginTop: 18 }}><thead><tr><th className="l">Läge</th><th>Skott</th><th>Mål</th><th>Rädd%</th></tr></thead><tbody>{zone('Farliga', L.hd)}{zone('Medel', L.md)}{zone('Enkla', L.ld)}</tbody></table>
        </Panel>
      </div>
      <Panel title="Begrepp">
        <dl className={styles.terms}>{([
          ['xG', 'Förväntade mål: chansen att ett skott på mål blir mål, från 0 till 100 %.'],
          ['GSAx', 'Målvaktens räddade mål över förväntan: xG på skotten minus insläppta mål.'],
          ['Corsi (CF%)', 'Lagets andel av alla skottförsök: på mål, utanför och blockerade.'],
          ['Fenwick (FF%)', 'Som Corsi men utan blockerade skott.'],
          ['PDO', 'Skottprocent plus räddningsprocent. Drar sig mot 100 över tid, så det visar tur.'],
          ['Game Score', 'Spelarens match i ett tal: mål 0,75, assist 0,62, skott 0,075, blockerat skott 0,05, plus/minus 0,15 och utvisad minut −0,075.'],
          ['xPoäng', 'Poängen laget borde ha om varje match avgjordes av chanserna.'],
          ['Farligt skott', `Skott med minst ${Math.round(M.zones.hd * 100)} % chans att bli mål.`],
        ]).map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
      </Panel>
      <Panel title="Det modellen inte ser"><p className={styles.prose}>SHL publicerar ingen spårningsdata. Skottfart, passningar före skottet och trafik framför mål finns därför inte med. xG räknas bara på skott som går på mål; missade och blockerade skott räknas i Corsi och Fenwick.</p></Panel>
    </>
  )
}

// Put the puck anywhere (click, drag or arrow keys) and see what the model says
function Calculator({ model }: { model: ReturnType<typeof useModel> }) {
  const [p, setP] = useState({ x: 62, y: -48 }), [on, setOn] = useState<Extra[]>([])
  const xg = model.xg(p, on), c = at(p), flip = (k: Extra) => setOn(on.includes(k) ? on.filter((x) => x !== k) : [...on.filter((x) => !(k === 'Powerplay' && x === 'Boxplay') && !(k === 'Boxplay' && x === 'Powerplay')), k])
  const move = (e: React.KeyboardEvent) => {
    const d = ({ ArrowUp: [-5, 0], ArrowDown: [5, 0], ArrowLeft: [0, -5], ArrowRight: [0, 5] } as Record<string, [number, number]>)[e.key]
    if (d) { e.preventDefault(); setP({ x: Math.min(196, Math.max(2, p.x + d[0])), y: Math.min(142, Math.max(-142, p.y + d[1])) }) }
  }
  return (
    <div className={styles.calc}>
      <HalfRink label="Isen: välj varifrån skottet kommer" onPoint={setP}>
        <path d={`M${c.cx} ${c.cy}L140.8 40H159.2Z`} style={{ fill: 'var(--accent)', opacity: 0.16 }} />
        <g tabIndex={0} role="slider" aria-label="Puckens plats" aria-valuenow={Math.round(xg * 100)} aria-valuetext={`${dec(metres(p), 1)} m, ${dec(xg * 100, 1)} %`} onKeyDown={move} style={{ outline: 'none' }}>
          <circle {...c} r="17" style={{ fill: 'var(--accent)', opacity: 0.22 }} /><circle {...c} r="8" style={{ fill: 'var(--accent)' }} />
        </g>
      </HalfRink>
      <div className={styles.calcOut}>
        <b className="num" aria-live="polite">{dec(xg * 100, 1)}<small> %</small></b>
        <div className={styles.facts}><span><b className="num">{dec(metres(p), 1)} m</b> avstånd</span><span><b className="num">{Math.round(angle(p) * 180 / Math.PI)}°</b> vinkel</span><span><b className="num">1 / {Math.max(1, Math.round(1 / xg))}</b> skott</span></div>
        <div className={styles.toggles}>{EXTRAS.map((k) => <button key={k} className="chip" aria-pressed={on.includes(k)} onClick={() => flip(k)}>{k}</button>)}</div>
      </div>
    </div>
  )
}

// The season's shots in ten equally big groups by xG: what the model said beside what happened
function Calibration({ shots }: { shots: Shot[] }) {
  const s = shots.filter((x) => !x.en).sort((a, b) => a.xg - b.xg), n = 10
  if (s.length < 200) return null
  const bins = Array.from({ length: n }, (_, i) => { const b = s.slice(Math.floor(i * s.length / n), Math.floor((i + 1) * s.length / n)); return { want: sum(b.map((x) => x.xg)) / b.length, got: sum(b.map((x) => x.g)) / b.length } })
  const mx = Math.max(...bins.flatMap((b) => [b.want, b.got]))
  return (
    <>
      <div className={styles.key}><span><i style={{ background: 'color-mix(in srgb, var(--text) 24%, var(--tile))' }} />Modellen, mål i %</span><span><i style={{ background: 'var(--text)' }} />Blev mål i %</span></div>
      <Fit>{(W) => {
        const H = Math.max(220, Math.min(430, W * 0.62)), w = W / n, bw = Math.min(20, w * 0.36), Y = (v: number) => H - v / mx * (H - 24)
        return (
          <svg className={styles.svg} viewBox={`0 0 ${W} ${H + 24}`} role="img" aria-label="Förväntad och verklig målprocent">
            {bins.map((b, i) => <g key={i}><title>{`${dec(b.want * 100, 1)} % väntat, ${dec(b.got * 100, 1)} % mål`}</title>
              <rect className={styles.cal} x={i * w + w / 2 - bw - 1} y={Y(b.want)} width={bw} height={H - Y(b.want)} rx="5" /><rect className={styles.real} x={i * w + w / 2 + 1} y={Y(b.got)} width={bw} height={Math.max(2, H - Y(b.got))} rx="5" />
              <text className={styles.lbl} x={i * w + w / 2} y={H + 18} textAnchor="middle">{dec(b.want * 100, W > 520 ? 1 : 0)}</text></g>)}
          </svg>
        )
      }}</Fit>
    </>
  )
}
