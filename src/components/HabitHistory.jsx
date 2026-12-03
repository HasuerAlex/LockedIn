import { useEffect, useMemo, useRef, useState } from 'react'
import { Table2, BarChart3, LineChart as LineIcon, CalendarDays } from 'lucide-react'
import { addDays, mondayOf, toKey } from '../lib/utils'
import { locale, t, translatedList } from '../lib/i18n'

/*
 * Habit-Verlauf: Kalender-Heatmap (ein Feld pro Tag, Spalten = Wochen, Zeilen = Mo–So)
 * plus Säulen mit der Quote pro Woche/Monat. Farbe = eine neutrale Stufenskala (--color-heat-0…4).
 * „Alle“: Anteil erledigter Habits am Tag; einzelnes Habit: erledigt / nicht erledigt.
 */

const PERIODS = {
  month: { get label() { return t('Monat') }, weeks: 5, bucket: 'week' },
  half: { get label() { return t('6 Monate') }, weeks: 26, bucket: 'month' },
  year: { get label() { return t('Jahr') }, weeks: 53, bucket: 'month' },
}
const DAY_LABELS = translatedList(['Mo', '', 'Mi', '', 'Fr', '', 'So'])
const HEAT = ['var(--color-heat-0)', 'var(--color-heat-1)', 'var(--color-heat-2)', 'var(--color-heat-3)', 'var(--color-heat-4)']
const pct = (v) => (locale() === 'en-GB' ? `${Math.round(v * 100)}%` : `${Math.round(v * 100)} %`)
const fmtDay = (d) => d.toLocaleDateString(locale(), { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })
const fmtMonth = (d, long) => d.toLocaleDateString(locale(), { month: long ? 'long' : 'short' })

export function HabitHistory({ today, habits, log }) {
  const [period, setPeriod] = useState('month')
  const [habitId, setHabitId] = useState('all')
  const [showTable, setShowTable] = useState(false)
  const [view, setView] = useState('calendar') // 'calendar' | 'line'
  const [lineMode, setLineMode] = useState('all') // 'all' = ein Strich, 'each' = je Habit
  // In der Linien-Ansicht zählen die Kennzahlen immer alle Habits
  const effectiveId = view === 'line' ? 'all' : habitId
  const selected = habits.filter((h) => effectiveId === 'all' || h.id === effectiveId)
  const single = effectiveId !== 'all'

  const data = useMemo(() => {
    const { weeks, bucket } = PERIODS[period]
    const todayKey = toKey(today)
    const start = addDays(mondayOf(today), -(weeks - 1) * 7)
    const days = []
    for (let i = 0; i < weeks * 7; i++) {
      const date = addDays(start, i)
      const key = toKey(date)
      const future = key > todayKey
      const done = future ? 0 : selected.filter((h) => log[h.id]?.[key]).length
      days.push({ date, key, future, done, total: selected.length, share: selected.length ? done / selected.length : 0 })
    }
    const past = days.filter((d) => !d.future)

    // Säulen: pro Woche (Monat) oder pro Kalendermonat (6 Monate / Jahr)
    const buckets = []
    for (const d of past) {
      const id = bucket === 'week' ? toKey(mondayOf(d.date)) : `${d.date.getFullYear()}-${d.date.getMonth()}`
      let b = buckets.at(-1)
      if (!b || b.id !== id) buckets.push((b = { id, first: d.date, last: d.date, done: 0, total: 0, days: 0 }))
      b.done += d.done
      b.total += d.total
      b.days += 1
      b.last = d.date
    }

    // Kennzahlen: Tage „geschafft“ = alle gewählten Habits erledigt
    const isFull = (d) => d.total > 0 && d.done === d.total
    let longest = 0
    let run = 0
    for (const d of past) {
      run = isFull(d) ? run + 1 : 0
      longest = Math.max(longest, run)
    }
    let current = 0
    for (let i = past.length - 1; i >= 0; i--) {
      if (isFull(past[i])) current++
      else if (i === past.length - 1) continue // heute noch offen → Serie zählt ab gestern
      else break
    }
    const done = past.reduce((a, d) => a + d.done, 0)
    const total = past.reduce((a, d) => a + d.total, 0)
    return { days, buckets, weeks, done, total, fullDays: past.filter(isFull).length, pastDays: past.length, longest, current }
  }, [period, today, log, habits, effectiveId]) // eslint-disable-line react-hooks/exhaustive-deps

  const lines = useMemo(() => lineData(period, today, habits, log, lineMode), [period, today, habits, log, lineMode])

  const level = (d) => (d.future || d.total === 0 ? null : single ? (d.done ? 4 : 0) : d.done === 0 ? 0 : Math.max(1, Math.ceil(d.share * 4)))
  const habitName = single ? t(selected[0]?.name ?? '') : t('alle Habits')

  if (habits.length === 0) return null

  return (
    <div className="space-y-4">

      {/* Filter in einer Zeile über dem Diagramm */}
      <div className="flex flex-wrap items-center gap-2">
        <div role="radiogroup" aria-label={t('Zeitraum')} className="inline-flex gap-1 rounded-2xl bg-fill p-1">
          {Object.entries(PERIODS).map(([key, p]) => (
            <button
              key={key}
              role="radio"
              aria-checked={period === key}
              onClick={() => setPeriod(key)}
              className={`h-9 rounded-xl px-3 text-footnote font-semibold ${period === key ? 'bg-surface text-label shadow-sm' : 'text-label-2 hover:text-label'}`}
            >
              {p.label}
            </button>
          ))}
        </div>
        <div role="radiogroup" aria-label={t('Darstellung')} className="inline-flex gap-1 rounded-2xl bg-fill p-1">
          {[
            ['calendar', t('Kalender'), CalendarDays],
            ['line', t('Linie'), LineIcon],
          ].map(([key, label, Icon]) => (
            <button
              key={key}
              role="radio"
              aria-checked={view === key}
              onClick={() => setView(key)}
              className={`inline-flex h-9 items-center gap-1.5 rounded-xl px-3 text-footnote font-semibold ${view === key ? 'bg-surface text-label shadow-sm' : 'text-label-2 hover:text-label'}`}
            >
              <Icon className="size-4" aria-hidden />
              {label}
            </button>
          ))}
        </div>
        {view === 'line' ? (
          <div role="radiogroup" aria-label={t('Linien')} className="inline-flex gap-1 rounded-2xl bg-fill p-1">
            {[
              ['all', t('Ein Strich')],
              ['each', t('Je Habit')],
            ].map(([key, label]) => (
              <button
                key={key}
                role="radio"
                aria-checked={lineMode === key}
                onClick={() => setLineMode(key)}
                className={`h-9 rounded-xl px-3 text-footnote font-semibold ${lineMode === key ? 'bg-surface text-label shadow-sm' : 'text-label-2 hover:text-label'}`}
              >
                {label}
              </button>
            ))}
          </div>
        ) : (
        <label className="flex items-center gap-2 text-footnote text-label-2">
          <span className="sr-only">Habit</span>
          <select
            value={habitId}
            onChange={(e) => setHabitId(e.target.value)}
            className="h-11 max-w-56 rounded-2xl bg-fill px-3 text-subhead font-semibold text-label outline-none focus:ring-2 focus:ring-label"
          >
            <option value="all">{t('Alle Habits')}</option>
            {habits.map((h) => (
              <option key={h.id} value={h.id}>
                {t(h.name)}
              </option>
            ))}
          </select>
        </label>
        )}
      </div>

      <div className="rounded-3xl bg-surface p-5">
        {/* Kennzahlen */}
        <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Stat label={single ? t('Erledigt') : t('Alle geschafft')}>
            {data.fullDays} <span className="text-label-2">{t('von {n} Tagen', { n: data.pastDays })}</span>
          </Stat>
          <Stat label={t('Quote')}>{data.total ? pct(data.done / data.total) : '–'}</Stat>
          <Stat label={t('Aktuelle Serie')}>{data.current === 1 ? t('1 Tag') : t('{n} Tage', { n: data.current })}</Stat>
          <Stat label={t('Längste Serie')}>{data.longest === 1 ? t('1 Tag') : t('{n} Tage', { n: data.longest })}</Stat>
        </dl>

        <div className="mt-5 flex items-center justify-between gap-3">
          <h3 className="text-footnote font-semibold text-label-2">
            {view === 'line' ? `${lines.caption}: ${lineMode === 'all' ? t('alle Habits zusammen') : t('je Habit')}` : t('Pro Tag: {name}', { name: habitName })}
          </h3>
          <button
            onClick={() => setShowTable(!showTable)}
            aria-pressed={showTable}
            className="inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-footnote font-semibold text-label-2 hover:bg-fill hover:text-label"
          >
            {showTable ? <BarChart3 className="size-4" aria-hidden /> : <Table2 className="size-4" aria-hidden />}
            {showTable ? t('Diagramm') : t('Tabelle')}
          </button>
        </div>

        {view === 'line' ? (
          showTable ? <LineTable lines={lines} /> : <LineChartView lines={lines} />
        ) : showTable ? (
          <BucketTable buckets={data.buckets} bucket={PERIODS[period].bucket} />
        ) : (
          <>
            <Heatmap days={data.days} weeks={data.weeks} level={level} single={single} period={period} />
            <Legend single={single} />
            <h3 className="mt-6 text-footnote font-semibold text-label-2">{PERIODS[period].bucket === 'week' ? t('Quote pro Woche') : t('Quote pro Monat')}</h3>
            <Bars buckets={data.buckets} bucket={PERIODS[period].bucket} />
          </>
        )}
      </div>
    </div>
  )
}

function Stat({ label, children }) {
  return (
    <div className="rounded-2xl bg-bg p-3">
      <dt className="text-footnote text-label-2">{label}</dt>
      <dd className="mt-0.5 text-headline font-bold tabular-nums">{children}</dd>
    </div>
  )
}

/* ---------- Tooltip (gemeinsam für Heatmap und Säulen) ---------- */

function useTooltip() {
  const ref = useRef(null)
  const [tip, setTip] = useState(null) // { x, y, value, label }
  const show = (e, value, label) => {
    const box = ref.current.getBoundingClientRect()
    const r = e.currentTarget.getBoundingClientRect()
    setTip({ x: r.left + r.width / 2 - box.left, y: r.top - box.top, value, label })
  }
  const node = tip && (
    <div
      role="status"
      className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-full rounded-xl bg-label px-2.5 py-1.5 text-center whitespace-nowrap text-on-label shadow-lg"
      style={{ left: Math.max(60, Math.min(tip.x, (ref.current?.clientWidth ?? 0) - 60)), top: tip.y - 6 }}
    >
      <span className="block text-subhead font-semibold tabular-nums">{tip.value}</span>
      <span className="block text-caption opacity-80">{tip.label}</span>
    </div>
  )
  return { ref, show, hide: () => setTip(null), node }
}

/* ---------- Heatmap ---------- */

/** Breite eines Elements beobachten (für Zellgröße und Beschriftungsabstände) */
function useWidth() {
  const ref = useRef(null)
  const [width, setWidth] = useState(0)
  useEffect(() => {
    if (!ref.current) return
    const ro = new ResizeObserver(([e]) => setWidth(e.contentRect.width))
    ro.observe(ref.current)
    return () => ro.disconnect()
  }, [])
  return [ref, width]
}

function Heatmap({ days, weeks, level, single, period }) {
  const tt = useTooltip()
  const [boxRef, boxWidth] = useWidth()
  const labelCol = 24 // Breite der Wochentag-Spalte in px
  const gap = weeks > 30 ? 2 : 3
  // Zellgröße aus der verfügbaren Breite, in der Monatsansicht höchstens 32 px
  const maxCell = period === 'month' ? 32 : 18
  const cell = boxWidth ? Math.max(3, Math.min(maxCell, Math.floor((boxWidth - labelCol - weeks * gap) / weeks))) : 10
  const colWidth = cell + gap

  // Monatsname über der ersten Woche, die den 1. enthält – nur wenn genug Abstand zum vorigen ist
  const minLabelGap = 28
  const monthLabels = []
  for (let w = 0; w < weeks; w++) {
    const week = days.slice(w * 7, w * 7 + 7)
    const first = week.find((d) => d.date.getDate() === 1)
    const date = (first ?? (w === 0 ? week[0] : null))?.date
    if (!date) continue
    const prev = monthLabels.at(-1)
    if (prev && (w - prev.w) * colWidth < minLabelGap) {
      if (prev.w === 0) monthLabels.pop() // erste (angeschnittene) Spalte weicht dem echten Monatsanfang
      else continue
    }
    monthLabels.push({ w, date })
  }

  return (
    <div ref={boxRef} className="mt-2">
      <div ref={tt.ref} className="relative inline-block" onPointerLeave={tt.hide}>
        {/* Monatsnamen */}
        <div className="relative h-4" style={{ marginLeft: labelCol, width: weeks * colWidth }} aria-hidden>
          {monthLabels.map(({ w, date }) => (
            <span key={w} className="absolute top-0 text-caption leading-none whitespace-nowrap text-label-2" style={{ left: w * colWidth }}>
              {fmtMonth(date)}
            </span>
          ))}
        </div>
        <div className="flex">
          {/* Wochentage */}
          <div className="grid shrink-0" style={{ width: labelCol, gridTemplateRows: `repeat(7, ${cell}px)`, rowGap: gap }} aria-hidden>
            {DAY_LABELS.map((l, i) => (
              <span key={i} className="flex items-center text-caption leading-none text-label-2">
                {cell >= 9 ? l : ''}
              </span>
            ))}
          </div>
          {/* Tage */}
          <div
            role="img"
            aria-label={single ? t('Kalender: jeder Tag als Feld, dunkler = erledigt. Zahlen in der Tabellenansicht.') : t('Kalender: jeder Tag als Feld, dunkler = mehr Habits erledigt. Zahlen in der Tabellenansicht.')}
            className="grid grid-flow-col"
            style={{ gridTemplateRows: `repeat(7, ${cell}px)`, gridAutoColumns: `${cell}px`, gap }}
          >
            {days.map((d) => {
              const lv = level(d)
              if (lv === null) return <span key={d.key} />
              const value = single ? (d.done ? t('Erledigt') : t('Nicht erledigt')) : t('{n} von {total} erledigt', { n: d.done, total: d.total })
              return (
                <span
                  key={d.key}
                  className="cursor-pointer transition-opacity hover:opacity-70"
                  style={{ background: HEAT[lv], borderRadius: Math.max(1.5, cell / 5) }}
                  onPointerEnter={(e) => tt.show(e, value, fmtDay(d.date))}
                  onPointerDown={(e) => tt.show(e, value, fmtDay(d.date))}
                />
              )
            })}
          </div>
        </div>
        {tt.node}
      </div>
    </div>
  )
}

function Legend({ single }) {
  return (
    <div className="mt-2 flex items-center gap-1.5 text-caption text-label-2" aria-hidden>
      {single ? (
        <>
          <span className="size-3 rounded-[3px]" style={{ background: HEAT[4] }} /> {t('erledigt')}
          <span className="ml-3 size-3 rounded-[3px]" style={{ background: HEAT[0] }} /> {t('nicht erledigt')}
        </>
      ) : (
        <>
          {t('keine')}
          {HEAT.map((c, i) => (
            <span key={i} className="size-3 rounded-[3px]" style={{ background: c }} />
          ))}
          {t('alle erledigt')}
        </>
      )}
    </div>
  )
}

/* ---------- Säulen: Quote pro Woche / Monat ---------- */

const bucketLabel = (b, bucket, long) =>
  bucket === 'week'
    ? `${b.first.toLocaleDateString(locale(), { day: 'numeric', month: 'numeric' })}${long ? `–${b.last.toLocaleDateString(locale(), { day: 'numeric', month: 'numeric' })}` : ''}`
    : `${fmtMonth(b.first, long)}${long ? ` ${b.first.getFullYear()}` : ''}`

function Bars({ buckets, bucket }) {
  const tt = useTooltip()
  const h = 96
  return (
    <div ref={tt.ref} className="relative mt-2" onPointerLeave={tt.hide}>
      <div className="relative flex h-[96px] items-end gap-[2px] border-b border-separator" style={{ height: h }}>
        {/* Hilfslinien 50 % / 100 % */}
        {[0.5, 1].map((g) => (
          <div key={g} className="pointer-events-none absolute inset-x-0 border-t border-separator" style={{ bottom: g * h }} aria-hidden>
            <span className="absolute -top-2 left-0 bg-surface pr-1 text-caption leading-none text-label-2">{pct(g)}</span>
          </div>
        ))}
        {buckets.map((b, i) => {
          const q = b.total ? b.done / b.total : 0
          const isLast = i === buckets.length - 1
          return (
            <button
              key={b.id}
              type="button"
              aria-label={`${bucketLabel(b, bucket, true)}: ${pct(q)}`}
              onPointerEnter={(e) => tt.show(e, pct(q), bucketLabel(b, bucket, true))}
              onFocus={(e) => tt.show(e, pct(q), bucketLabel(b, bucket, true))}
              onBlur={tt.hide}
              className="group relative flex h-full min-w-0 flex-1 items-end justify-center"
            >
              <span
                className="block w-full max-w-10 rounded-t-[4px] bg-heat-4 transition-opacity group-hover:opacity-70"
                style={{ height: `${Math.max(q * 100, q > 0 ? 2 : 0)}%` }}
              />
              {isLast && (
                <span className="absolute text-caption font-semibold whitespace-nowrap tabular-nums text-label" style={{ bottom: `calc(${q * 100}% + 4px)` }}>
                  {pct(q)}
                </span>
              )}
            </button>
          )
        })}
      </div>
      <div className="mt-1 flex gap-[2px]" aria-hidden>
        {buckets.map((b, i) => (
          <span key={b.id} className="flex min-w-0 flex-1 justify-center overflow-visible text-caption whitespace-nowrap text-label-2">
            {buckets.length > 8 && i % 2 ? '' : bucketLabel(b, bucket, false)}
          </span>
        ))}
      </div>
      {tt.node}
    </div>
  )
}

function BucketTable({ buckets, bucket }) {
  return (
    <table className="mt-2 w-full text-subhead">
      <thead>
        <tr className="text-left text-footnote text-label-2">
          <th className="py-1.5 font-semibold">{bucket === 'week' ? t('Woche') : t('Monat')}</th>
          <th className="py-1.5 text-right font-semibold">{t('Erledigt')}</th>
          <th className="py-1.5 text-right font-semibold">{t('Quote')}</th>
        </tr>
      </thead>
      <tbody className="divide-y divide-separator">
        {[...buckets].reverse().map((b) => (
          <tr key={b.id}>
            <td className="py-1.5">{bucketLabel(b, bucket, true)}</td>
            <td className="py-1.5 text-right tabular-nums">
              {b.done} / {b.total}
            </td>
            <td className="py-1.5 text-right font-semibold tabular-nums">{b.total ? pct(b.done / b.total) : '–'}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

/* ---------- Linien-Diagramm ---------- */

// Ausgeschrieben, damit Tailwind die Farb-Variablen in den Build übernimmt
const SERIES = [
  'var(--color-series-1)',
  'var(--color-series-2)',
  'var(--color-series-3)',
  'var(--color-series-4)',
  'var(--color-series-5)',
  'var(--color-series-6)',
  'var(--color-series-7)',
  'var(--color-series-8)',
]

/**
 * Verlaufskurve, ein Punkt pro Tag, eckig von Tag zu Tag. Jeder Punkt zeigt nur diesen Tag:
 * „Ein Strich“: wie viele Habits an dem Tag erledigt sind (0 bis alle).
 * „Je Habit“: pro Habit eine Linie zwischen „nein“ (0) und „ja“ (1) – an dem Tag gemacht oder nicht.
 *   Damit die Linien sich nicht verdecken, liegt jede leicht versetzt (nur in der Zeichnung, nicht im Wert).
 * Heute erscheint erst, wenn schon etwas abgehakt ist.
 */
const PERIOD_DAYS = { month: 30, half: 182, year: 365 }

function lineData(period, today, habits, log, mode) {
  const all = mode === 'all'
  const groups = all ? [{ id: 'all', name: t('Alle Habits'), habits }] : habits.slice(0, SERIES.length).map((h) => ({ id: h.id, name: t(h.name), habits: [h] }))
  const days = PERIOD_DAYS[period]
  const done = (h, key) => Boolean(log[h.id]?.[key])
  const points = []
  for (let i = days - 1; i >= 0; i--) {
    const date = addDays(today, -i)
    const key = toKey(date)
    const counts = groups.map((g) => g.habits.filter((h) => done(h, key)).length)
    // heute noch nichts abgehakt → Tag weglassen statt als verpasst werten
    if (i === 0 && counts.every((c) => c === 0)) break
    points.push({
      date,
      label: fmtDay(date),
      values: counts,
      details: groups.map((g, gi) =>
        all ? t('{n} von {total} erledigt', { n: counts[gi], total: g.habits.length }) : counts[gi] ? t('erledigt') : i === 0 ? t('noch offen') : t('verpasst'),
      ),
    })
  }
  if (!all) {
    const n = groups.length
    return {
      series: groups.map((g, i) => ({ id: g.id, name: g.name, color: SERIES[i], offset: n > 1 ? (i - (n - 1) / 2) * Math.min(0.07, 0.5 / n) : 0 })),
      points,
      domain: [-0.35, 1.35],
      ticks: [0, 1],
      tickLabel: (v) => (v ? t('ja') : t('nein')),
      format: (v) => (v ? '✓' : '✗'),
      endLabels: false,
      caption: t('Pro Tag gemacht oder nicht'),
      perDay: true,
      capped: habits.length > SERIES.length,
    }
  }
  // y-Bereich: immer mit 0, etwas Luft, auf „schöne“ Schritte gerundet
  const vals = points.flatMap((p) => p.values)
  let lo = 0
  let hi = Math.max(habits.length, 1, ...vals)
  const step = [1, 2, 5, 10, 20, 25, 50, 100].find((st) => (hi - lo) / st <= 6) ?? 100
  lo = Math.floor(lo / step) * step
  hi = Math.ceil(hi / step) * step
  const ticks = []
  for (let v = lo; v <= hi + 1e-9; v += step) ticks.push(v)
  return {
    series: groups.map((g) => ({ id: g.id, name: g.name, color: 'var(--color-label)' })),
    points,
    domain: [lo, hi],
    ticks,
    caption: t('Erledigte Habits pro Tag'),
    perDay: true,
    capped: false,
  }
}

const signed = (v) => v.toLocaleString(locale())

function LineChartView({ lines }) {
  const [boxRef, width] = useWidth()
  const [hover, setHover] = useState(null) // Index des Punkts unter dem Zeiger
  const { series, points } = lines
  const h = 200
  const padL = 46 // Platz für 0 / 50 / 100 %
  const padR = 44 // Platz für den Endwert
  const padT = 10
  const padB = 24 // Platz für die Zeitachse
  const w = Math.max(240, width)
  const innerW = w - padL - padR
  const innerH = h - padT - padB
  const x = (i) => padL + (points.length > 1 ? (i / (points.length - 1)) * innerW : innerW / 2)
  const [lo, hi] = lines.domain
  const y = (v) => padT + ((hi - v) / (hi - lo)) * innerH
  // Linienzug; fehlende Werte unterbrechen die Linie
  const path = (si) => {
    let d = ''
    let pen = false
    points.forEach((p, i) => {
      const v = p.values[si]
      if (v == null) return void (pen = false)
      d += `${pen ? 'L' : 'M'}${x(i)},${y(v + (series[si].offset ?? 0))}`
      pen = true
    })
    return d
  }

  // Achsenbeschriftung: Monatsanfänge (Wochen) bzw. jeder 7. Tag, nur mit genug Abstand
  const ticks = []
  points.forEach((p, i) => {
    // bis ~1 Monat: jeder 7. Tag als Datum; länger: Monatsanfänge als Monatsname
    const short = points.length <= 40
    const isTick = short ? (points.length - 1 - i) % 7 === 0 : i === 0 || p.date.getMonth() !== points[i - 1].date.getMonth()
    if (!isTick) return
    if (ticks.length && x(i) - x(ticks.at(-1).i) < 40) return
    ticks.push({ i, text: short ? p.date.toLocaleDateString(locale(), { day: 'numeric', month: 'numeric' }) : fmtMonth(p.date) })
  })

  const pickIndex = (clientX) => {
    const box = boxRef.current.getBoundingClientRect()
    const rel = clientX - box.left - padL
    const i = Math.round((rel / innerW) * (points.length - 1))
    setHover(Math.max(0, Math.min(points.length - 1, i)))
  }
  const last = points.length - 1
  const active = hover ?? null
  const tipLeft = active != null ? Math.max(70, Math.min(x(active), w - 70)) : 0

  if (!points.length) return <p className="py-6 text-center text-subhead text-label-2">{t('Noch keine Daten in diesem Zeitraum.')}</p>

  return (
    <div className="mt-2">
      {/* Legende (ab 2 Linien), Strich-Symbol wie die Linie */}
      {series.length > 1 && (
        <ul className="mb-2 flex flex-wrap gap-x-4 gap-y-1 text-footnote text-label-2" aria-label={t('Legende')}>
          {series.map((s) => (
            <li key={s.id} className="inline-flex items-center gap-1.5">
              <span className="h-0.5 w-4 rounded-full" style={{ background: s.color }} aria-hidden />
              {s.name}
            </li>
          ))}
        </ul>
      )}
      <div ref={boxRef} className="relative" onPointerLeave={() => setHover(null)}>
        <svg
          width={w}
          height={h}
          className="block touch-pan-y outline-none focus-visible:ring-2 focus-visible:ring-label"
          role="img"
          tabIndex={0}
          aria-label={t('Liniendiagramm {caption}. Mit Pfeiltasten durch die Punkte gehen, Werte auch in der Tabelle.', { caption: lines.caption })}
          onPointerMove={(e) => pickIndex(e.clientX)}
          onPointerDown={(e) => pickIndex(e.clientX)}
          onFocus={() => setHover(last)}
          onBlur={() => setHover(null)}
          onKeyDown={(e) => {
            if (e.key === 'ArrowLeft') setHover((i) => Math.max(0, (i ?? last) - 1))
            if (e.key === 'ArrowRight') setHover((i) => Math.min(last, (i ?? last) + 1))
          }}
        >
          {/* Hilfslinien: Haarlinie, durchgezogen */}
          {lines.ticks.map((g) => (
            <g key={g}>
              <line x1={padL} x2={w - padR} y1={y(g)} y2={y(g)} stroke={g === 0 ? 'var(--color-label-2)' : 'var(--color-separator)'} strokeWidth="1" />
              <text x={padL - 6} y={y(g) + 4} textAnchor="end" fontSize="12" fill="var(--color-label-2)">
                {lines.tickLabel ? lines.tickLabel(g) : signed(g)}
              </text>
            </g>
          ))}
          {ticks.map((tick) => (
            <text key={tick.i} x={x(tick.i)} y={h - 6} textAnchor={tick.i === 0 ? 'start' : 'middle'} fontSize="12" fill="var(--color-label-2)">
              {tick.text}
            </text>
          ))}
          {/* Fadenkreuz */}
          {active != null && <line x1={x(active)} x2={x(active)} y1={padT} y2={padT + innerH} stroke="var(--color-label-2)" strokeWidth="1" />}
          {series.map((s, si) => (
            <path key={s.id} d={path(si)} fill="none" stroke={s.color} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
          ))}
          {/* Endpunkte mit Wert (bis 4 Linien), sonst nur Punkte */}
          {series.map((s, si) => {
            const v = points[last].values[si]
            if (v == null) return null
            return (
              <g key={s.id}>
                <circle cx={x(last)} cy={y(v + (s.offset ?? 0))} r="4" fill={s.color} stroke="var(--color-surface)" strokeWidth="2" />
                {series.length <= 4 && lines.endLabels !== false && (
                  <text x={x(last) + 8} y={y(v) + 4} fontSize="12" fontWeight="600" fill="var(--color-label)">
                    {signed(v)}
                  </text>
                )}
              </g>
            )
          })}
          {active != null &&
            series.map((s, si) => {
              const v = points[active].values[si]
              return v == null ? null : <circle key={s.id} cx={x(active)} cy={y(v + (s.offset ?? 0))} r="4" fill={s.color} stroke="var(--color-surface)" strokeWidth="2" />
            })}
        </svg>
        {active != null && (
          <div
            role="status"
            className="pointer-events-none absolute top-0 z-10 -translate-x-1/2 rounded-xl bg-label px-3 py-2 text-on-label shadow-lg"
            style={{ left: tipLeft }}
          >
            <p className="text-caption whitespace-nowrap opacity-80">{points[active].label}</p>
            <ul className="mt-0.5 space-y-0.5">
              {series.map((s, si) => (
                <li key={s.id} className="flex items-center gap-2 text-footnote whitespace-nowrap">
                  {series.length > 1 && <span className="h-0.5 w-3 rounded-full" style={{ background: s.color }} aria-hidden />}
                  <span className="font-semibold tabular-nums">{(lines.format ?? signed)(points[active].values[si])}</span>
                  <span className="opacity-80">
                    {series.length > 1 ? `${s.name}: ` : ''}
                    {points[active].details[si]}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
      {lines.capped && <p className="mt-2 text-footnote text-label-2">{t('Es sind nur die ersten 8 Habits zu sehen, damit die Linien unterscheidbar bleiben.')}</p>}
    </div>
  )
}

function LineTable({ lines }) {
  return (
    <div className="mt-2 overflow-x-auto">
      <table className="w-full text-subhead">
        <thead>
          <tr className="text-left text-footnote text-label-2">
            <th className="py-1.5 pr-3 font-semibold">{lines.perDay ? t('Tag') : t('Woche')}</th>
            {lines.series.map((s) => (
              <th key={s.id} className="py-1.5 pl-3 text-right font-semibold whitespace-nowrap">
                {s.name}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-separator">
          {[...lines.points].reverse().map((p) => (
            <tr key={p.label}>
              <td className="py-1.5 pr-3 whitespace-nowrap">
                {p.date.toLocaleDateString(locale(), lines.perDay ? { weekday: 'short', day: 'numeric', month: 'numeric' } : { day: 'numeric', month: 'short', year: 'numeric' })}
              </td>
              {p.values.map((v, i) => (
                <td key={i} className="py-1.5 pl-3 text-right tabular-nums">
                  {(lines.format ?? signed)(v)} <span className="text-footnote text-label-2">({p.details[i]})</span>
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
