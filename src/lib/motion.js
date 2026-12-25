import { useEffect, useRef, useState } from 'react'

/*
 * Kleine Bewegungen in der App.
 * – Spotlight: Elemente mit data-spotlight bekommen die Mausposition als --mx/--my (CSS zeichnet das Licht).
 * – Magnetisch: Buttons mit data-magnetic neigen sich leicht zur Maus.
 * Beides nur mit Maus und nur, wenn „Bewegung reduzieren“ aus ist.
 */
export const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

let installed = false
export function installPointerEffects() {
  if (installed || typeof window === 'undefined') return
  installed = true
  let magnet = null
  const release = () => {
    if (magnet) magnet.style.translate = ''
    magnet = null
  }
  document.addEventListener(
    'pointermove',
    (e) => {
      if (e.pointerType !== 'mouse' || reducedMotion()) return
      const target = e.target instanceof Element ? e.target : null
      const spot = target?.closest('[data-spotlight]')
      if (spot) {
        const r = spot.getBoundingClientRect()
        spot.style.setProperty('--mx', `${e.clientX - r.left}px`)
        spot.style.setProperty('--my', `${e.clientY - r.top}px`)
      }
      const m = target?.closest('[data-magnetic]')
      if (m !== magnet) release()
      if (m && !m.disabled) {
        magnet = m
        const r = m.getBoundingClientRect()
        const dx = ((e.clientX - (r.left + r.width / 2)) / r.width) * 8
        const dy = ((e.clientY - (r.top + r.height / 2)) / r.height) * 6
        m.style.translate = `${dx.toFixed(1)}px ${dy.toFixed(1)}px`
      }
    },
    { passive: true },
  )
  document.addEventListener('pointerleave', release)
  window.addEventListener('blur', release)
}

/**
 * Zahl, die zum neuen Wert hochzählt (Start: aktueller angezeigter Wert, damit eine Unterbrechung sofort weiterläuft).
 * Beim ersten Anzeigen steht der Wert gleich da.
 */
export function useCountUp(target, duration = 700) {
  const [value, setValue] = useState(target)
  const shown = useRef(target)
  useEffect(() => {
    if (target == null || shown.current == null || reducedMotion()) {
      shown.current = target
      setValue(target)
      return
    }
    const from = shown.current
    if (from === target) return
    let raf
    const start = performance.now()
    const tick = (now) => {
      const p = Math.min(1, (now - start) / duration)
      const eased = 1 - Math.pow(1 - p, 3)
      const v = from + (target - from) * eased
      shown.current = v
      setValue(v)
      if (p < 1) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [target, duration])
  return value
}

/**
 * Richtung für Übergänge: vorwärts (größerer Index/spätere Woche) → 'slide-forward', zurück → 'slide-back'.
 * Gibt beim ersten Anzeigen keine Klasse zurück.
 */
export function useSlideClass(position) {
  const prev = useRef(position)
  const cls = useRef('')
  if (prev.current !== position) {
    cls.current = position > prev.current ? 'slide-forward' : 'slide-back'
    prev.current = position
  }
  return cls.current
}

/**
 * Änderung als sanften Übergang der ganzen Seite zeigen (View Transitions).
 * kind steuert die Art in index.css (html[data-vt=…]); ohne Unterstützung oder bei „Bewegung reduzieren“ sofort.
 */
export function withTransition(kind, update) {
  if (!document.startViewTransition || reducedMotion()) {
    update()
    return
  }
  const root = document.documentElement
  root.dataset.vt = kind
  const tr = document.startViewTransition(update)
  tr.finished.finally(() => {
    if (root.dataset.vt === kind) delete root.dataset.vt
  })
}
