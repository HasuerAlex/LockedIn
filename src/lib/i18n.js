/*
 * Sprache der App. Die deutschen Texte im Code sind zugleich die Schlüssel:
 * t('Speichern') liefert auf Englisch den Eintrag aus i18n-en.js, sonst den deutschen Text.
 * Platzhalter: t('{n} von {total} erledigt', { n: 2, total: 3 }).
 * Eine weitere Sprache braucht nur eine weitere Datei wie i18n-en.js.
 */
import { EN } from './i18n-en.js'

export const LANGS = { de: 'Deutsch', en: 'English' }
const KEY = 'lockedin:lang'

/** Gespeicherte Wahl, sonst Sprache des Geräts (Deutsch nur bei deutschem Gerät, sonst Englisch) */
function detect() {
  try {
    const saved = localStorage.getItem(KEY)
    if (LANGS[saved]) return saved
  } catch {
    /* Speicher nicht verfügbar */
  }
  const nav = typeof navigator !== 'undefined' ? navigator.languages?.[0] || navigator.language || 'de' : 'de'
  return nav.toLowerCase().startsWith('de') ? 'de' : 'en'
}

let lang = typeof window !== 'undefined' ? detect() : 'de'
if (typeof document !== 'undefined') document.documentElement.lang = lang

export const getLang = () => lang

export function setLang(next) {
  if (!LANGS[next]) return
  lang = next
  try {
    localStorage.setItem(KEY, next)
  } catch {
    /* egal */
  }
  if (typeof document !== 'undefined') document.documentElement.lang = next
}

/** Gebietsschema für Datum und Zahlen */
export const locale = () => (lang === 'en' ? 'en-GB' : 'de-AT')

const DICTS = { en: EN }

export function t(de, vars) {
  let s = DICTS[lang]?.[de] ?? de
  if (vars) s = s.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? vars[k] : m))
  return s
}

/** Zahl im Format der gewählten Sprache */
export const num = (v, opts) => Number(v).toLocaleString(locale(), opts)

/** Liste, deren Einträge beim Lesen übersetzt werden (z. B. Wochentage) */
export function translatedList(list) {
  const out = []
  list.forEach((de, i) => Object.defineProperty(out, i, { get: () => t(de), enumerable: true }))
  return out
}
