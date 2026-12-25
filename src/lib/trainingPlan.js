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
import { addDaysKey, weekSessions } from './week.js'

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

/** Zonentabellen (Z1 …) für Rad (nach FTP), Laufen (nach 5-/10-km-Zeit) und Schwimmen (nach lockerem 100-m-Tempo) */
export function zoneTable(s) {
  const { ftp, p5, swimEasy } = zonesOf(s)
  const bike = [
    ['Z1', t('Regeneration'), 0, 0.55],
    ['Z2', t('Grundlage'), 0.56, 0.75],
    ['Z3', t('Tempo'), 0.76, 0.9],
    ['Z4', t('Schwelle'), 0.91, 1.05],
    ['Z5', 'VO2max', 1.06, 1.2],
    ['Z6', t('Anaerob'), 1.21, 1.5],
  ].map(([z, name, lo, hi]) => [z, name, ftp ? `${Math.round(ftp * lo)}–${Math.round(ftp * hi)} W` : `${Math.round(lo * 100)}–${Math.round(hi * 100)} %`])
  // Tempo als Vielfaches des 5-km-Tempos (größer = langsamer); angezeigt schnell–langsam
  const run = [
    ['Z1', t('Regeneration'), 1.35, 1.45],
    ['Z2', t('Grundlage'), 1.2, 1.34],
    ['Z3', t('Tempo'), 1.1, 1.19],
    ['Z4', t('Schwelle'), 1.04, 1.09],
    ['Z5', 'VO2max', 0.96, 1.03],
  ].map(([z, name, lo, hi]) => [z, name, p5 ? `${fmtPace(p5 * lo)}–${fmtPace(p5 * hi)} /km` : '–'])
  // Sekunden pro 100 m relativ zum lockeren Dauertempo
  const swim = [
    ['Z1', t('Regeneration'), 6, 12],
    ['Z2', t('Grundlage'), 0, 5],
    ['Z3', t('Tempo'), -5, -1],
    ['Z4', t('Schwelle'), -10, -6],
    ['Z5', 'Sprint', -16, -11],
  ].map(([z, name, lo, hi]) => [z, name, swimEasy ? `${fmtPace(swimEasy + lo)}–${fmtPace(swimEasy + hi)} /100 m` : '–'])
  return { bike, run, swim, hasBike: Boolean(ftp), hasRun: Boolean(p5), hasSwim: Boolean(swimEasy) }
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

/** Montag der Woche, in der `key` liegt */
export const mondayKey = (key) => {
  const [y, m, d] = key.split('-').map(Number)
  return addDaysKey(key, -((new Date(Date.UTC(y, m - 1, d)).getUTCDay() + 6) % 7))
}

/** Erste Planwoche: Woche des Zielstarts (aus dem Ziel-Banner), damit Phasen und Tests fest bleiben */
export const anchorOf = (goal, fallbackKey) => {
  const start = goal?.startDate ? mondayKey(goal.startDate) : fallbackKey
  return start <= fallbackKey ? start : fallbackKey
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

/* ---------- Tests automatisch eintragen ---------- */

let seq = 0
const newId = () => `test${Date.now().toString(36)}${(seq++).toString(36)}`

const FTP_TEST = () => ({
  sport: 'bike',
  test: 'ftp',
  title: t('Rad: FTP-Test'),
  duration: 60,
  intensity: 'high',
  details: t('20 min einrollen mit 3 × 1 min zügig, 5 min locker, 20 min so hart wie gleichmäßig möglich, 10 min ausrollen. Neue FTP = 95 % der Durchschnittswatt.'),
})
const RUN_TEST = () => ({
  sport: 'run',
  test: 'run5k',
  title: t('Laufen: 5-km-Test'),
  duration: 45,
  intensity: 'high',
  details: t('15 min einlaufen mit 3 Steigerungen, 5 km so schnell wie gleichmäßig möglich, 10 min auslaufen. Zeit danach im Saison-Tab eintragen.'),
})

/**
 * Testwoche: FTP-Test statt der letzten Radeinheit unter 2 h (sonst der letzten langen; ohne Rad am Samstag dazu),
 * 5-km-Test statt der letzten lockeren Laufeinheit unter 1,5 h, möglichst nicht am FTP-Tag (ohne Lauf am Sonntag dazu).
 * Nur offene Einheiten ab `firstDay`. Wiederkehrende werden nur in dieser Woche ersetzt.
 * Gibt neue { plans, recurringState } zurück.
 */
export function placeTests({ plans, recurring, recurringState }, weekKey, firstDay = 0) {
  const sessions = weekSessions({ plans, recurring, recurringState }, weekKey).filter((s) => !s.done && !s.test && s.day >= firstDay)
  let list = [...(plans[weekKey] ?? [])]
  const state = { ...(recurringState[weekKey] ?? {}) }
  const lastOf = (arr) => arr.reduce((best, s) => (!best || s.day >= best.day ? s : best), null)

  const replace = (target, test, fallbackDay) => {
    if (!target) {
      const day = Math.max(fallbackDay, firstDay)
      list.push({ id: newId(), day: Math.min(6, day), ...test(), done: false, distance: null, start: null })
      return Math.min(6, day)
    }
    const orig = { title: target.title, duration: target.duration, intensity: target.intensity ?? 'low', details: target.details ?? null }
    if (target.recurring) {
      state[target.id] = 'skipped'
      list.push({ id: newId(), day: target.day, ...test(), replaces: target.id, orig, done: false, distance: null, start: target.start ?? null })
    } else {
      list = list.map((s) => (s.id === target.id ? { ...s, ...test(), orig } : s))
    }
    return target.day
  }

  const bike = sessions.filter((s) => s.sport === 'bike')
  const ftpDay = replace(lastOf(bike.filter((s) => (Number(s.duration) || 0) < 120)) ?? lastOf(bike), FTP_TEST, 5)

  const run = sessions.filter((s) => s.sport === 'run')
  const easy = run.filter((s) => s.intensity !== 'high' && (Number(s.duration) || 0) < 90)
  const target = lastOf(easy.filter((s) => s.day !== ftpDay)) ?? lastOf(easy) ?? lastOf(run.filter((s) => (Number(s.duration) || 0) < 90))
  replace(target, RUN_TEST, ftpDay === 6 ? 5 : 6)

  return { plans: { ...plans, [weekKey]: list }, recurringState: { ...recurringState, [weekKey]: state } }
}
