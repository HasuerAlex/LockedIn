import { useEffect, useMemo, useRef, useState } from 'react'
import { Table2, BarChart3, ChevronRight, X, LineChart as LineIcon, CalendarDays } from 'lucide-react'
import { addDays, mondayOf, toKey } from '../lib/utils'

/*
 * Habit-Verlauf: Kalender-Heatmap (ein Feld pro Tag, Spalten = Wochen, Zeilen = Mo–So)
 * plus Säulen mit der Quote pro Woche/Monat. Farbe = eine neutrale Stufenskala (--color-heat-0…4).
 * „Alle“: Anteil erledigter Habits am Tag; einzelnes Habit: erledigt / nicht erledigt.
 */

const PERIODS = {
  month: { label: 'Monat', weeks: 5, bucket: 'week' },
  half: { label: '6 Monate', weeks: 26, bucket: 'month' },
  year: { label: 'Jahr', weeks: 53, bucket: 'month' },
}
const DAY_LABELS = ['Mo', '', 'Mi', '', 'Fr', '', 'So']
const HEAT = ['var(--color-heat-0)', 'var(--color-heat-1)', 'var(--color-heat-2)', 'var(--color-heat-3)', 'var(--color-heat-4)']
const pct = (v) => `${Math.round(v * 100)} %`
const fmtDay = (d) => d.toLocaleDateString('de-AT', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })
const fmtMonth = (d, long) => d.toLocaleDateString('de-AT', { month: long ? 'long' : 'short' })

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
  const habitName = single ? selected[0]?.name : 'alle Habits'

  if (habits.length === 0) return null

  return (
    <div className="space-y-4">

      {/* Filter in einer Zeile über dem Diagramm */}
      <div className="flex flex-wrap items-center gap-2">
        <div role="radiogroup" aria-label="Zeitraum" className="inline-flex gap-1 rounded-2xl bg-fill p-1">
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
        <div role="radiogroup" aria-label="Darstellung" className="inline-flex gap-1 rounded-2xl bg-fill p-1">
          {[
            ['calendar', 'Kalender', CalendarDays],
            ['line', 'Linie', LineIcon],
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
          <div role="radiogroup" aria-label="Linien" className="inline-flex gap-1 rounded-2xl bg-fill p-1">
            {[
              ['all', 'Ein Strich'],
              ['each', 'Je Habit'],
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
            <option value="all">Alle Habits</option>
            {habits.map((h) => (
              <option key={h.id} value={h.id}>
                {h.name}
              </option>
            ))}
          </select>
        </label>
        )}
      </div>

      <div className="rounded-3xl bg-surface p-5">
        {/* Kennzahlen */}
        <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Stat label={single ? 'Erledigt' : 'Alle geschafft'}>
            {data.fullDays} <span className="text-label-2">von {data.pastDays} Tagen</span>
          </Stat>
          <Stat label="Quote">{data.total ? pct(data.done / data.total) : '–'}</Stat>
          <Stat label="Aktuelle Serie">{data.current} {data.current === 1 ? 'Tag' : 'Tage'}</Stat>
          <Stat label="Längste Serie">{data.longest} {data.longest === 1 ? 'Tag' : 'Tage'}</Stat>
        </dl>

        <div className="mt-5 flex items-center justify-between gap-3">
          <h3 className="text-footnote font-semibold text-label-2">
            {view === 'line' ? `${lines.caption}: ${lineMode === 'all' ? 'alle Habits zusammen' : 'je Habit'}` : `Pro Tag: ${habitName}`}
          </h3>
          <button
            onClick={() => setShowTable(!showTable)}
            aria-pressed={showTable}
            className="inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-footnote font-semibold text-label-2 hover:bg-fill hover:text-label"
          >
            {showTable ? <BarChart3 className="size-4" aria-hidden /> : <Table2 className="size-4" aria-hidden />}
            {showTable ? 'Diagramm' : 'Tabelle'}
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
            <h3 className="mt-6 text-footnote font-semibold text-label-2">Quote pro {PERIODS[period].bucket === 'week' ? 'Woche' : 'Monat'}</h3>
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
            aria-label={`Kalender: jeder Tag als Feld, dunkler = ${single ? 'erledigt' : 'mehr Habits erledigt'}. Zahlen in der Tabellenansicht.`}
            className="grid grid-flow-col"
            style={{ gridTemplateRows: `repeat(7, ${cell}px)`, gridAutoColumns: `${cell}px`, gap }}
          >
            {days.map((d) => {
              const lv = level(d)
              if (lv === null) return <span key={d.key} />
              const value = single ? (d.done ? 'Erledigt' : 'Nicht erledigt') : `${d.done} von ${d.total} erledigt`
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
          <span className="size-3 rounded-[3px]" style={{ background: HEAT[4] }} /> erledigt
          <span className="ml-3 size-3 rounded-[3px]" style={{ background: HEAT[0] }} /> nicht erledigt
        </>
      ) : (
        <>
          keine
          {HEAT.map((c, i) => (
            <span key={i} className="size-3 rounded-[3px]" style={{ background: c }} />
          ))}
          alle erledigt
        </>
      )}
    </div>
  )
}

/* ---------- Säulen: Quote pro Woche / Monat ---------- */

const bucketLabel = (b, bucket, long) =>
  bucket === 'week'
    ? `${b.first.toLocaleDateString('de-AT', { day: 'numeric', month: 'numeric' })}${long ? `–${b.last.toLocaleDateString('de-AT', { day: 'numeric', month: 'numeric' })}` : ''}`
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
            <span className="absolute -top-2 left-0 bg-surface pr-1 text-caption leading-none text-label-2">{g * 100} %</span>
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
          <th className="py-1.5 font-semibold">{bucket === 'week' ? 'Woche' : 'Monat'}</th>
          <th className="py-1.5 text-right font-semibold">Erledigt</th>
          <th className="py-1.5 text-right font-semibold">Quote</th>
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
 * „Je Habit“: die Serie an dem Tag – steigt mit jedem erledigten Tag, fällt auf 0, wenn einer verpasst ist.
 * Heute erscheint erst, wenn schon etwas abgehakt ist; eine offene Serie reißt heute noch nicht.
 */
const PERIOD_DAYS = { month: 30, half: 182, year: 365 }

function lineData(period, today, habits, log, mode) {
  const all = mode === 'all'
  const groups = all ? [{ id: 'all', name: 'Alle Habits', habits }] : habits.slice(0, SERIES.length).map((h) => ({ id: h.id, name: h.name, habits: [h] }))
  const days = PERIOD_DAYS[period]
  const done = (h, key) => Boolean(log[h.id]?.[key])
  // Serie am Tag vor dem Zeitraum, damit eine laufende Serie nicht bei 0 beginnt
  const streaks = groups.map((g) => {
    let n = 0
    while (n < 2000 && done(g.habits[0], toKey(addDays(today, -days - n)))) n++
    return n
  })
  const points = []
  for (let i = days - 1; i >= 0; i--) {
    const date = addDays(today, -i)
    const key = toKey(date)
    const counts = groups.map((g) => g.habits.filter((h) => done(h, key)).length)
    // heute noch nichts abgehakt → Tag weglassen statt als verpasst werten
    if (i === 0 && counts.every((c) => c === 0)) break
    if (!all) groups.forEach((_, gi) => (streaks[gi] = counts[gi] ? streaks[gi] + 1 : i === 0 ? streaks[gi] : 0))
    points.push({
      date,
      label: fmtDay(date),
      values: all ? counts : [...streaks],
      details: groups.map((g, gi) =>
        all ? `${counts[gi]} von ${g.habits.length} erledigt` : counts[gi] ? 'erledigt' : i === 0 ? 'noch offen' : 'verpasst',
      ),
    })
  }
  // y-Bereich: immer mit 0, etwas Luft, auf „schöne“ Schritte gerundet
  const vals = points.flatMap((p) => p.values)
  let lo = 0
  let hi = Math.max(all ? habits.length : 0, ...vals)
  if (hi < (all ? 1 : 4)) hi = all ? 1 : 4
  const step = [1, 2, 5, 10, 20, 25, 50, 100].find((st) => (hi - lo) / st <= (all ? 6 : 4)) ?? 100
  lo = Math.floor(lo / step) * step
  hi = Math.ceil(hi / step) * step
  const ticks = []
  for (let v = lo; v <= hi + 1e-9; v += step) ticks.push(v)
  return {
    series: groups.map((g, i) => ({ id: g.id, name: g.name, color: all ? 'var(--color-label)' : SERIES[i] })),
    points,
    domain: [lo, hi],
    ticks,
    caption: all ? 'Erledigte Habits pro Tag' : 'Serie in Tagen',
    perDay: true,
    capped: mode === 'each' && habits.length > SERIES.length,
  }
}

const signed = (v) => v.toLocaleString('de-AT')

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
      d += `${pen ? 'L' : 'M'}${x(i)},${y(v)}`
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
    ticks.push({ i, text: short ? p.date.toLocaleDateString('de-AT', { day: 'numeric', month: 'numeric' }) : fmtMonth(p.date) })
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

  if (!points.length) return <p className="py-6 text-center text-subhead text-label-2">Noch keine Daten in diesem Zeitraum.</p>

  return (
    <div className="mt-2">
      {/* Legende (ab 2 Linien), Strich-Symbol wie die Linie */}
      {series.length > 1 && (
        <ul className="mb-2 flex flex-wrap gap-x-4 gap-y-1 text-footnote text-label-2" aria-label="Legende">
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
          aria-label={`Liniendiagramm ${lines.caption}. Mit Pfeiltasten durch die Punkte gehen, Werte auch in der Tabelle.`}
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
                {signed(g)}
              </text>
            </g>
          ))}
          {ticks.map((t) => (
            <text key={t.i} x={x(t.i)} y={h - 6} textAnchor={t.i === 0 ? 'start' : 'middle'} fontSize="12" fill="var(--color-label-2)">
              {t.text}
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
                <circle cx={x(last)} cy={y(v)} r="4" fill={s.color} stroke="var(--color-surface)" strokeWidth="2" />
                {series.length <= 4 && (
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
              return v == null ? null : <circle key={s.id} cx={x(active)} cy={y(v)} r="4" fill={s.color} stroke="var(--color-surface)" strokeWidth="2" />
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
                  <span className="font-semibold tabular-nums">{signed(points[active].values[si])}</span>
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
      {lines.capped && <p className="mt-2 text-footnote text-label-2">Es sind nur die ersten 8 Habits zu sehen, damit die Linien unterscheidbar bleiben.</p>}
    </div>
  )
}

function LineTable({ lines }) {
  return (
    <div className="mt-2 overflow-x-auto">
      <table className="w-full text-subhead">
        <thead>
          <tr className="text-left text-footnote text-label-2">
            <th className="py-1.5 pr-3 font-semibold">{lines.perDay ? 'Tag' : 'Woche'}</th>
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
                {p.date.toLocaleDateString('de-AT', lines.perDay ? { weekday: 'short', day: 'numeric', month: 'numeric' } : { day: 'numeric', month: 'short', year: 'numeric' })}
              </td>
              {p.values.map((v, i) => (
                <td key={i} className="py-1.5 pl-3 text-right tabular-nums">
                  {signed(v)} <span className="text-footnote text-label-2">({p.details[i]})</span>
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

/* ---------- Kompakte Vorschau unter den Habits + Dialog mit dem vollen Diagramm ---------- */

const PREVIEW_WEEKS = 12

export default function HabitHistoryCard({ today, habits, log }) {
  const [open, setOpen] = useState(false)
  if (habits.length === 0) return null

  const todayKey = toKey(today)
  const start = addDays(mondayOf(today), -(PREVIEW_WEEKS - 1) * 7)
  const days = Array.from({ length: PREVIEW_WEEKS * 7 }, (_, i) => {
    const date = addDays(start, i)
    const key = toKey(date)
    if (key > todayKey) return { key, lv: null }
    const done = habits.filter((h) => log[h.id]?.[key]).length
    return { key, lv: done === 0 ? 0 : Math.max(1, Math.ceil((done / habits.length) * 4)), done }
  })
  // Quote der letzten 28 Tage bis heute
  let done = 0
  let total = 0
  for (let i = 0; i < 28; i++) {
    const key = toKey(addDays(today, -i))
    done += habits.filter((h) => log[h.id]?.[key]).length
    total += habits.length
  }

  return (
    <>
      <button
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        className="flex w-full items-center gap-4 rounded-3xl bg-surface p-4 text-left transition-colors hover:bg-fill/50 sm:p-5"
      >
        <span className="min-w-0 flex-1">
          <span className="block text-headline font-semibold">Verlauf</span>
          <span className="block text-subhead text-label-2">
            Letzte 4 Wochen: <span className="font-semibold text-label tabular-nums">{total ? pct(done / total) : '–'}</span>
          </span>
          {/* Mini-Kalender: 12 Wochen */}
          <span
            className="mt-3 grid grid-flow-col gap-[3px]"
            style={{ gridTemplateRows: 'repeat(7, 8px)', gridAutoColumns: '8px' }}
            aria-hidden
          >
            {days.map((d) => (
              <span key={d.key} className="rounded-[2px]" style={{ background: d.lv === null ? 'transparent' : HEAT[d.lv] }} />
            ))}
          </span>
        </span>
        <span className="flex shrink-0 items-center gap-1 self-start text-subhead text-label-2">
          Öffnen <ChevronRight className="size-5" aria-hidden />
        </span>
      </button>

      {open && <HistoryDialog onClose={() => setOpen(false)} today={today} habits={habits} log={log} />}
    </>
  )
}

function HistoryDialog({ onClose, ...props }) {
  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose()
    document.addEventListener('keydown', onKey)
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = prev
    }
  }, [onClose])

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 sm:items-center sm:p-4" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="history-title"
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[94dvh] w-full max-w-5xl flex-col overflow-hidden rounded-t-3xl bg-bg shadow-2xl sm:rounded-3xl"
      >
        <div className="flex shrink-0 items-center justify-between gap-3 px-5 pt-3 pb-2">
          <h2 id="history-title" className="text-title-2 font-bold">
            Habit-Verlauf
          </h2>
          <button
            onClick={onClose}
            aria-label="Schließen"
            autoFocus
            className="grid size-11 place-items-center rounded-full text-label-2 hover:bg-fill hover:text-label"
          >
            <X className="size-5" />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:px-5">
          <HabitHistory {...props} />
        </div>
      </div>
    </div>
  )
}
