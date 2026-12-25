/*
 * Darstellung: 'system' (wie das Gerät), 'light' oder 'dark'. Gilt pro Gerät (Browser-Speicher).
 * Gesetzt wird data-theme auf <html>; index.css wählt danach die Farben.
 * index.html setzt den gespeicherten Wert schon vor dem ersten Bild, damit nichts aufblitzt.
 */
const KEY = 'lockedin:theme'
const BG = { light: '#f2f2f7', dark: '#000000' }

export function getTheme() {
  try {
    const v = localStorage.getItem(KEY)
    return v === 'light' || v === 'dark' ? v : 'system'
  } catch {
    return 'system'
  }
}

/** Tatsächlich sichtbare Darstellung ('light' | 'dark') */
export const effectiveTheme = (mode = getTheme()) =>
  mode === 'system' ? (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light') : mode

export function applyTheme(mode) {
  const root = document.documentElement
  if (mode === 'system') delete root.dataset.theme
  else root.dataset.theme = mode
  // Farbe der Browser-/Statusleiste anpassen
  document.querySelectorAll('meta[name="theme-color"]').forEach((m) => {
    if (mode === 'system') m.setAttribute('content', m.media.includes('dark') ? BG.dark : BG.light)
    else m.setAttribute('content', BG[mode])
  })
}

export function setTheme(mode) {
  try {
    if (mode === 'system') localStorage.removeItem(KEY)
    else localStorage.setItem(KEY, mode)
  } catch {
    /* Speicher nicht verfügbar: gilt dann nur bis zum Neuladen */
  }
  applyTheme(mode)
}

/**
 * Modus wechseln mit Kreis-Animation: Der neue Modus breitet sich vom Schalter aus kreisförmig über die Seite aus.
 * `update` ändert den React-Zustand (läuft innerhalb des Übergangs, damit der Schalter schon richtig steht).
 * Ohne View-Transitions im Browser oder bei „Bewegung reduzieren“: sofort umschalten.
 */
export function switchTheme(mode, fromEl, update) {
  const apply = () => {
    setTheme(mode)
    update?.()
  }
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  if (!document.startViewTransition || reduce || effectiveTheme(mode) === effectiveTheme(getTheme())) {
    apply()
    return
  }
  const r = fromEl?.getBoundingClientRect()
  const x = r ? r.left + r.width / 2 : window.innerWidth / 2
  const y = r ? r.top + r.height / 2 : 0
  const radius = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y))
  const transition = document.startViewTransition(apply)
  transition.ready
    .then(() => {
      document.documentElement.animate(
        { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${radius}px at ${x}px ${y}px)`] },
        { duration: 500, easing: 'cubic-bezier(0.23, 1, 0.32, 1)', pseudoElement: '::view-transition-new(root)' },
      )
    })
    .catch(() => {})
}
