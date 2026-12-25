import { useEffect, useRef } from 'react'
import { t } from '../lib/i18n'

const ROW = 40 // Höhe einer Zeile in px
const VISIBLE = 5 // sichtbare Zeilen (Mitte = gewählt)

/**
 * Drehrad wie am iPhone: eine Walze, die man mit Finger, Mausrad oder Pfeiltasten dreht.
 * Einrasten über CSS scroll-snap; der Wert ändert sich, sobald die Walze steht.
 */
function Wheel({ values, value, onChange, label, format = (v) => v }) {
  const ref = useRef(null)
  const timer = useRef(null)
  const index = Math.max(0, values.indexOf(value))

  // Walze auf den Wert setzen (beim Start und wenn er sich von außen ändert)
  useEffect(() => {
    const el = ref.current
    if (el && Math.round(el.scrollTop / ROW) !== index) el.scrollTop = index * ROW
  }, [index])
  useEffect(() => () => clearTimeout(timer.current), [])

  const settle = () => {
    clearTimeout(timer.current)
    timer.current = setTimeout(() => {
      const el = ref.current
      if (!el) return
      const i = Math.min(values.length - 1, Math.max(0, Math.round(el.scrollTop / ROW)))
      if (values[i] !== value) onChange(values[i])
    }, 90)
  }

  const step = (d) => {
    const i = Math.min(values.length - 1, Math.max(0, index + d))
    ref.current?.scrollTo({ top: i * ROW, behavior: 'smooth' })
    if (values[i] !== value) onChange(values[i])
  }

  const onKey = (e) => {
    const moves = { ArrowUp: -1, ArrowDown: 1, PageUp: -10, PageDown: 10 }
    if (e.key in moves) {
      e.preventDefault()
      step(moves[e.key])
    } else if (e.key === 'Home' || e.key === 'End') {
      e.preventDefault()
      step(e.key === 'Home' ? -values.length : values.length)
    }
  }

  return (
    <div
      ref={ref}
      role="spinbutton"
      tabIndex={0}
      aria-label={label}
      aria-valuenow={value}
      aria-valuetext={`${format(value)} ${label}`}
      aria-valuemin={values[0]}
      aria-valuemax={values[values.length - 1]}
      onScroll={settle}
      onKeyDown={onKey}
      className="no-scrollbar relative w-16 snap-y snap-mandatory overflow-y-scroll overscroll-contain rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-label"
      style={{
        height: ROW * VISIBLE,
        maskImage: 'linear-gradient(to bottom, transparent, black 30%, black 70%, transparent)',
        WebkitMaskImage: 'linear-gradient(to bottom, transparent, black 30%, black 70%, transparent)',
      }}
    >
      <div style={{ height: ROW * Math.floor(VISIBLE / 2) }} aria-hidden />
      {values.map((v, i) => (
        <div
          key={v}
          onClick={() => step(i - index)}
          aria-hidden
          className={`grid snap-center cursor-pointer place-items-center text-title-3 tabular-nums transition-colors ${v === value ? 'font-semibold text-label' : 'text-label-2'}`}
          style={{ height: ROW }}
        >
          {format(v)}
        </div>
      ))}
      <div style={{ height: ROW * Math.floor(VISIBLE / 2) }} aria-hidden />
    </div>
  )
}

const pad = (n) => String(n).padStart(2, '0')
const range = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i)
const SECONDS = range(0, 59)

/**
 * Zeit als „m:ss“ mit zwei Walzen (Minuten, Sekunden).
 * value: Text wie „21:30“; onChange liefert wieder Text.
 */
export default function TimeWheel({ value, onChange, minMinutes, maxMinutes, label }) {
  const [m, s] = String(value).split(':').map(Number)
  const minutes = range(minMinutes, maxMinutes)
  const mm = Math.min(maxMinutes, Math.max(minMinutes, m || minMinutes))
  const ss = Math.min(59, Math.max(0, s || 0))
  const set = (nm, ns) => onChange(`${nm}:${pad(ns)}`)

  return (
    <div role="group" aria-label={label} className="relative flex items-center justify-center gap-1 rounded-2xl bg-bg px-3">
      {/* Markierung der gewählten Zeile */}
      <div className="pointer-events-none absolute inset-x-3 rounded-xl bg-fill" style={{ height: ROW, top: `calc(50% - ${ROW / 2}px)` }} aria-hidden />
      <div className="relative flex items-center">
        <Wheel values={minutes} value={mm} onChange={(v) => set(v, ss)} label={t('Minuten')} />
        <span className="w-4 text-center text-title-3 font-semibold" aria-hidden>
          :
        </span>
        <Wheel values={SECONDS} value={ss} onChange={(v) => set(mm, v)} label={t('Sekunden')} format={pad} />
      </div>
      <div className="relative ml-2 flex flex-col gap-1 text-footnote text-label-2" aria-hidden>
        <span>min</span>
        <span>sek</span>
      </div>
    </div>
  )
}
