import { LineChart as ArcLineChart, type LineChartStrings } from '@/components/arc/line-chart/line-chart'
import { locale } from '@/i18n'

export interface Series { pts: number[]; color: string; label: string; area?: boolean }

const CHART_STRINGS: LineChartStrings = { series: 'serier', exploreBy: 'utforska per', chooseSeries: 'Välj en serie att visa', of: 'av', shown: 'serier visas', to: 'till', latest: 'senast', loading: 'Laddar' }

// Lines over time: Arc's line chart, with a crosshair readout of every series and toggles when there are several.
// fromZero false lets the axis start near the data (save percentages).
export function LineChart({ series, label, xLabels, tips, yFmt = (v) => String(v), fromZero = true, category = 'Datum', height = 220 }: {
  series: Series[]
  label: string
  xLabels: string[]
  tips?: string[] // the crosshair's title for each point, when it should say more than the axis (default: the axis label)
  yFmt?: (v: number) => string
  fromZero?: boolean
  category?: string
  height?: number
}) {
  const data = xLabels.map((x, i) => ({ key: String(i), label: tips?.[i] ?? x, axisLabel: x, values: Object.fromEntries(series.map((s, k) => [`s${k}`, s.pts[i]])) }))
  return (
    <ArcLineChart data={data} series={series.map((s, k) => ({ key: `s${k}`, label: s.label, color: s.color, area: !!s.area }))}
      label={label} categoryLabel={category} height={height} fromZero={fromZero} locale={locale()} strings={CHART_STRINGS}
      formatTick={yFmt} formatValue={(v) => yFmt(v)} emptyLabel="Inga värden ännu" />
  )
}
