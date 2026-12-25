import { useEffect, useRef, useState } from 'react'

/* Kleine Bewegungen in der App (Zähler, Richtung, Übergänge). Alles respektiert „Bewegung reduzieren“. */
export const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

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
