import { useLayoutEffect, useRef, useState } from 'react'
import type { KeyboardEvent, PointerEvent } from 'react'

/** Categorical colors exist for eight slots; more models than that are not drawn. */
export const SERIES_SLOTS = 8

export interface ChartSeries {
  name: string
  /** Fixed by the model's position in the upload, so a model keeps its color. */
  slot: number
  points: { x: number; y: number }[]
}

export interface ReferenceLine {
  label: string
  value: number
}

interface SweepChartProps {
  title: string
  unit: string
  xLabel: string
  series: ChartSeries[]
  format: (value: number) => string
  /** The x value the page has selected, drawn as a quiet vertical rule. */
  markX?: number
  limit?: ReferenceLine
  /** Static charts skip the hover and keyboard layer. */
  interactive?: boolean
  height?: number
}

const MARGIN = { top: 12, right: 16, bottom: 28, left: 52 }
const END_LABEL_SPACE = 84
const MIN_LABEL_GAP = 16

function niceStep(raw: number) {
  const power = 10 ** Math.floor(Math.log10(raw))
  const fraction = raw / power
  const nice =
    fraction <= 1 ? 1 : fraction <= 2 ? 2 : fraction <= 2.5 ? 2.5 : fraction <= 5 ? 5 : 10
  return nice * power
}

function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null)
  const [width, setWidth] = useState(0)
  useLayoutEffect(() => {
    const element = ref.current
    if (!element) return
    setWidth(element.clientWidth)
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width))
    observer.observe(element)
    return () => observer.disconnect()
  }, [])
  return [ref, width] as const
}

function describe({ title, unit, xLabel, series, format }: SweepChartProps) {
  const parts = series.map((item) => {
    const first = item.points[0]
    const last = item.points[item.points.length - 1]
    return `${item.name} goes from ${format(first.y)} at ${xLabel.toLowerCase()} ${first.x} to ${format(last.y)} at ${last.x}`
  })
  return `${title}, ${unit}, by ${xLabel.toLowerCase()}. ${parts.join('. ')}.`
}

/**
 * A line chart for one metric across a sweep, one line per model. Batch sizes are
 * spaced evenly in order, so doubling sweeps read as steady steps.
 */
export function SweepChart(props: SweepChartProps) {
  const {
    title,
    unit,
    xLabel,
    series,
    format,
    markX,
    limit,
    interactive = true,
    height = 220,
  } = props
  const [ref, width] = useWidth<HTMLDivElement>()
  const [active, setActive] = useState<number | null>(null)

  const xs = [...new Set(series.flatMap((item) => item.points.map((point) => point.x)))].sort(
    (a, b) => a - b,
  )
  const values = series.flatMap((item) => item.points.map((point) => point.y))
  const top = Math.max(...values, limit?.value ?? 0, 0)
  const step = niceStep((top || 1) / 4)
  const yMax = Math.ceil((top * 1.05) / step) * step || step
  const ticks = Array.from({ length: Math.round(yMax / step) + 1 }, (_, index) => index * step)

  // Name each line at its end when the ends sit well apart; otherwise use a legend.
  const plotHeight = height - MARGIN.top - MARGIN.bottom
  const yOf = (value: number) => MARGIN.top + plotHeight - (value / yMax) * plotHeight
  const ends = series
    .map((item) => ({ item, y: yOf(item.points[item.points.length - 1].y) }))
    .sort((a, b) => a.y - b.y)
  const endsApart = ends.every(
    (end, index) => index === 0 || end.y - ends[index - 1].y >= MIN_LABEL_GAP,
  )
  const directLabels = series.length <= 4 && endsApart
  const showLegend = series.length > 1 && !directLabels

  const right = MARGIN.right + (directLabels || limit ? END_LABEL_SPACE : 0)
  const plotWidth = Math.max(width - MARGIN.left - right, 1)
  const xOf = (value: number) => {
    const index = xs.indexOf(value)
    return MARGIN.left + (xs.length === 1 ? plotWidth / 2 : (index / (xs.length - 1)) * plotWidth)
  }
  const labelEvery = Math.max(1, Math.ceil(xs.length / Math.max(1, Math.floor(plotWidth / 36))))

  const onPointerMove = (event: PointerEvent<SVGRectElement>) => {
    const box = event.currentTarget.getBoundingClientRect()
    const fraction = (event.clientX - box.left) / box.width
    setActive(Math.round(fraction * (xs.length - 1)))
  }
  const onKeyDown = (event: KeyboardEvent<SVGSVGElement>) => {
    if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
      event.preventDefault()
      const delta = event.key === 'ArrowRight' ? 1 : -1
      setActive((current) => Math.min(xs.length - 1, Math.max(0, (current ?? -1) + delta)))
    } else if (event.key === 'Escape') {
      setActive(null)
    }
  }

  const activeX = active === null ? null : xs[active]
  const tooltipLeft = activeX === null ? 0 : xOf(activeX)
  const flip = tooltipLeft > width / 2

  return (
    <figure className="chart" ref={ref}>
      <figcaption className="chart-caption">
        <span className="chart-title">{title}</span>
        <span className="chart-unit">{unit}</span>
      </figcaption>
      {(showLegend || markX !== undefined) && (
        <ul className="chart-legend" aria-hidden="true">
          {showLegend &&
            series.map((item) => (
              <li key={item.name}>
                <span className={`chart-key series-${item.slot + 1}`} />
                {item.name}
              </li>
            ))}
          {markX !== undefined && xs.includes(markX) && (
            <li>
              <span className="chart-key chart-key-mark" />
              Selected, {xLabel.toLowerCase()} {markX}
            </li>
          )}
        </ul>
      )}
      {width > 0 && (
        <svg
          width={width}
          height={height}
          role="img"
          aria-label={describe(props)}
          tabIndex={interactive ? 0 : undefined}
          onKeyDown={interactive ? onKeyDown : undefined}
          onBlur={() => setActive(null)}
          className="chart-plot"
        >
          {ticks.map((tick) => (
            <g key={tick}>
              <line
                className="chart-grid"
                x1={MARGIN.left}
                x2={MARGIN.left + plotWidth}
                y1={yOf(tick)}
                y2={yOf(tick)}
              />
              <text
                className="chart-tick"
                x={MARGIN.left - 8}
                y={yOf(tick)}
                dy="0.32em"
                textAnchor="end"
              >
                {format(tick)}
              </text>
            </g>
          ))}
          {xs.map((x, index) =>
            index % labelEvery === 0 ||
            (index === xs.length - 1 && index % labelEvery >= labelEvery / 2) ? (
              <text key={x} className="chart-tick" x={xOf(x)} y={height - 8} textAnchor="middle">
                {x}
              </text>
            ) : null,
          )}

          {markX !== undefined && xs.includes(markX) && (
            <line
              className="chart-mark"
              x1={xOf(markX)}
              x2={xOf(markX)}
              y1={MARGIN.top}
              y2={MARGIN.top + plotHeight}
            />
          )}

          {limit && (
            <g>
              <line
                className="chart-limit"
                x1={MARGIN.left}
                x2={MARGIN.left + plotWidth}
                y1={yOf(limit.value)}
                y2={yOf(limit.value)}
              />
              <text
                className="chart-end-label"
                x={MARGIN.left + plotWidth + 8}
                y={yOf(limit.value)}
                dy="-0.2em"
              >
                {limit.label}
              </text>
              <text
                className="chart-tick"
                x={MARGIN.left + plotWidth + 8}
                y={yOf(limit.value)}
                dy="1.1em"
              >
                {format(limit.value)}
              </text>
            </g>
          )}

          {activeX !== null && (
            <line
              className="chart-crosshair"
              x1={xOf(activeX)}
              x2={xOf(activeX)}
              y1={MARGIN.top}
              y2={MARGIN.top + plotHeight}
            />
          )}

          {series.map((item) => (
            <g key={item.name} className={`series-${item.slot + 1}`}>
              <path
                className="chart-line"
                d={item.points
                  .map((point, index) => `${index ? 'L' : 'M'}${xOf(point.x)},${yOf(point.y)}`)
                  .join('')}
              />
              {item.points.map((point) => (
                <circle
                  key={point.x}
                  className="chart-dot"
                  cx={xOf(point.x)}
                  cy={yOf(point.y)}
                  r={point.x === activeX ? 5 : 4}
                />
              ))}
            </g>
          ))}

          {directLabels &&
            ends.map(({ item, y }) => (
              <text
                key={item.name}
                className="chart-end-label"
                x={xOf(item.points[item.points.length - 1].x) + 10}
                y={y}
                dy="0.32em"
              >
                {item.name}
              </text>
            ))}

          {interactive && (
            <rect
              className="chart-hit"
              x={MARGIN.left - 12}
              y={MARGIN.top}
              width={plotWidth + 24}
              height={plotHeight}
              onPointerMove={onPointerMove}
              onPointerLeave={() => setActive(null)}
            />
          )}
        </svg>
      )}
      {activeX !== null && (
        <div
          className="chart-tooltip"
          style={{
            left: flip ? undefined : tooltipLeft + 12,
            right: flip ? width - tooltipLeft + 12 : undefined,
          }}
          aria-hidden="true"
        >
          <div className="chart-tooltip-head">
            {xLabel} {activeX}
          </div>
          {series.map((item) => {
            const point = item.points.find((candidate) => candidate.x === activeX)
            return (
              <div key={item.name} className="chart-tooltip-row">
                <span className={`chart-key series-${item.slot + 1}`} />
                <strong>{point ? format(point.y) : 'No projection'}</strong>
                <span>{item.name}</span>
              </div>
            )
          })}
        </div>
      )}
    </figure>
  )
}

interface CheckMeterProps {
  actual: number
  limit: number
  outcome: 'met' | 'unmet'
}

/** Where a projection lands against a limit, on one shared scale from zero. */
export function CheckMeter({ actual, limit, outcome }: CheckMeterProps) {
  const scale = Math.max(actual, limit) * 1.2 || 1
  return (
    <div className={`meter meter-${outcome}`} aria-hidden="true">
      <div className="meter-fill" style={{ inlineSize: `${(actual / scale) * 100}%` }} />
      <div className="meter-limit" style={{ insetInlineStart: `${(limit / scale) * 100}%` }} />
    </div>
  )
}
