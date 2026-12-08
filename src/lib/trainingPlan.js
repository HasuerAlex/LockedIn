/*
 * Trainingsübersicht bis zum Ziel: Phasen, Belastung pro Woche, leichte Wochen und Tests,
 * dazu die Trainingszonen aus FTP, Laufzeit und Schwimmtempo. Es werden keine Einheiten erzeugt.
 *
 * Grundsätze (Standard der Ausdauer-Trainingslehre, keine medizinische Beratung):
 * - Phasen: Grundlage → Aufbau → Spitze → Tapering (1–2 Wochen vor dem Rennen weniger Umfang, Intensität bleibt).
 * - 3 Wochen steigend, 1 Woche leichter (≈ 65 %). Belastung steigt höchstens ≈ 10 % pro Woche.
 * - Rad-Zonen in % der FTP, Lauf-Tempo aus einer 5- oder 10-km-Zeit, Schwimmen aus dem Dauertempo pro 100 m.
 * - Alle 6 Wochen ein FTP-Test und ein 5-km-Testlauf.
 */
import { t } from './i18n.js'
import { addDaysKey } from './week.js'

const round5 = (v) => Math.round(v / 5) * 5

/* ---------- Zonen ---------- */

/** mm:ss aus Sekunden */
export const fmtPace = (sec) => `${Math.floor(sec / 60)}:${String(Math.round(sec % 60)).padStart(2, '0')}`

/** „4:35“ oder „19:45“ → Sekunden; ungültig → null */
export function parseTime(text) {
  const m = String(text ?? '').trim().match(/^(?:(\d+):)?(\d{1,2}):(\d{2})$/)
  if (!m) return null
  const sec = (Number(m[1] ?? 0) * 3600) + Number(m[2]) * 60 + Number(m[3])
  return sec > 0 ? sec : null
}

/** Zonen aus dem aktuellen Stand */
export function zonesOf(s) {
  const ftp = Number(s.ftp) || 0
  const runSec = parseTime(s.runTime)
  // 5-km-Tempo pro km (bei 10 km über die Riegel-Formel umgerechnet)
  const p5 = runSec ? (s.runDistance === '10k' ? (runSec * Math.pow(0.5, 1.06)) / 5 : runSec / 5) : null
  const swimEasy = parseTime(s.swimPace)
  const watts = (lo, hi) => (ftp ? `${round5(ftp * lo)}–${round5(ftp * hi)} W` : `${Math.round(lo * 100)}–${Math.round(hi * 100)} % FTP`)
  const pace = (f1, f2) => (p5 ? `${fmtPace(p5 * f1)}–${fmtPace(p5 * f2)} /km` : null)
  const swim = (d1, d2) => (swimEasy ? `${fmtPace(swimEasy + d1)}–${fmtPace(swimEasy + d2)} /100 m` : null)
  return {
    ftp,
    p5,
    swimEasy,
    bike: {
      z2: watts(0.56, 0.75),
      tempo: watts(0.76, 0.87),
      sweetspot: watts(0.88, 0.94),
      threshold: watts(0.95, 1.05),
      vo2: watts(1.06, 1.2),
    },
    run: {
      easy: pace(1.25, 1.35) ?? t('Gesprächstempo'),
      marathon: pace(1.13, 1.17) ?? t('Marathon-Tempo'),
      threshold: pace(1.05, 1.08) ?? t('Schwellentempo, ca. 1 h Renntempo'),
      interval: pace(0.97, 1.0) ?? t('5-km-Renntempo'),
    },
    swim: {
      easy: swim(0, 6) ?? t('ruhiges Tempo'),
      css: swim(-10, -6) ?? t('zügig, gleichmäßig'),
    },
  }
}

/* ---------- Phasen und Wochen ---------- */

export const PHASE_LABEL = {
  get base() { return t('Grundlage') },
  get build() { return t('Aufbau') },
  get peak() { return t('Spitze') },
  get taper() { return t('Tapering') },
}

/** Lange Rennen (Mittel-/Langdistanz, Marathon, Halbmarathon, Radrennen) bekommen 2 Wochen Tapering */
function taperWeeksOf(race = {}) {
  if (race.type === 'bike') return 2
  if (race.type === 'run') return race.variant === 'marathon' || race.variant === 'half' ? 2 : 1
  return race.variant === 'sprint' || race.variant === 'olympic' ? 1 : 2
}

/**
 * Wochen von `startKey` (Montag) bis zur Rennwoche:
 * [{ weekKey, phase, recovery, test, raceWeek, load }]; load = Belastung in % der stärksten Woche.
 */
export function planWeeks(goal, startKey) {
  const raceKey = goal.targetDate
  const [ry, rm, rd] = raceKey.split('-').map(Number)
  const raceDay = (new Date(Date.UTC(ry, rm - 1, rd)).getUTCDay() + 6) % 7
  const raceWeekKey = addDaysKey(raceKey, -raceDay)
  const keys = []
  for (let k = startKey; k <= raceWeekKey; k = addDaysKey(k, 7)) keys.push(k)
  if (!keys.length) return []

  const taperN = Math.min(taperWeeksOf(goal.race), Math.max(0, keys.length - 1))
  const train = keys.length - taperN
  const baseN = Math.max(train >= 6 ? 1 : 0, Math.round(train * 0.45))
  const peakN = train >= 3 ? Math.max(1, Math.round(train * 0.2)) : 0
  const buildN = Math.max(0, train - baseN - peakN)

  const START = 0.6 // erste Woche ≈ 60 % der stärksten
  const weeks = []
  let last = START
  let loadWeeks = 0
  for (let i = 0; i < keys.length; i++) {
    const raceWeek = i === keys.length - 1
    const inTaper = i >= train
    const phase = inTaper ? 'taper' : i < baseN ? 'base' : i < baseN + buildN ? 'build' : 'peak'
    const recovery = !inTaper && train >= 4 && i % 4 === 3
    let load
    if (inTaper) load = raceWeek ? 0.4 : 0.65
    else if (recovery) load = last * 0.65
    else {
      const progress = train > 1 ? i / Math.max(1, train - 1) : 1
      const wanted = START + (1 - START) * progress
      load = loadWeeks === 0 ? Math.min(wanted, START) : Math.min(wanted, last * 1.1)
      last = load
      loadWeeks++
    }
    weeks.push({ weekKey: keys[i], phase, recovery, test: !inTaper && i % 6 === 5, raceWeek, load: Math.round(load * 100) })
  }
  return weeks
}

/* ---------- Krankheit ---------- */

const keyParts = (key) => {
  const [y, m, d] = key.split('-').map(Number)
  const day = (new Date(Date.UTC(y, m - 1, d)).getUTCDay() + 6) % 7
  return { weekKey: addDaysKey(key, -day), day }
}

/**
 * Krank an `dateKey`: offene Plan-Einheiten an diesem Tag fallen aus, die nächsten 3 Tage werden locker und kürzer
 * (harte und lange Einheiten → höchstens 45 min locker, lockere → 70 %). Das Original bleibt in `orig` gespeichert.
 */
export function applySick(plans, dateKey) {
  const next = { ...plans }
  for (let k = 0; k <= 3; k++) {
    const { weekKey, day } = keyParts(addDaysKey(dateKey, k))
    if (!next[weekKey]) continue
    next[weekKey] = next[weekKey].map((s) => {
      if (!s.plan || s.done || s.sick || s.day !== day) return s
      const orig = { title: s.title, duration: s.duration, intensity: s.intensity, details: s.details ?? null }
      if (k === 0) return { ...s, cancelled: true, sick: dateKey, orig }
      const hard = s.intensity === 'high' || s.kind === 'long' || s.kind === 'test' || s.duration >= 90
      return hard
        ? { ...s, sick: dateKey, orig, intensity: 'low', duration: Math.min(45, round5(s.duration * 0.5)), title: t('Locker nach Krankheit'), details: t('Kurz und locker statt „{name}“. Wenn du dich noch krank fühlst, lass die Einheit aus.', { name: s.title }) }
        : { ...s, sick: dateKey, orig, duration: Math.max(20, round5(s.duration * 0.7)), details: [s.details, t('Wegen Krankheit gekürzt.')].filter(Boolean).join(' ') }
    })
  }
  return next
}

/** Krank-Markierung zurücknehmen: betroffene Einheiten wieder wie vorher */
export function undoSick(plans, dateKey) {
  const next = {}
  for (const [k, list] of Object.entries(plans)) {
    next[k] = list.map((s) => {
      if (s.sick !== dateKey) return s
      const { orig, sick, cancelled, ...rest } = s // eslint-disable-line no-unused-vars
      return { ...rest, ...orig }
    })
  }
  return next
}
