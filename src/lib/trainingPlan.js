/*
 * Trainingsplan-Generator: rechnet aus Ziel (Wettkampf + Datum), verfügbarer Zeit und aktuellem Stand
 * einen Plan bis zum Renntag und verteilt die Einheiten auf die Wochentage.
 *
 * Grundsätze (Standard der Ausdauer-Trainingslehre, keine medizinische Beratung):
 * - Phasen: Grundlage → Aufbau → Spitze → Tapering (1–2 Wochen vor dem Rennen weniger Umfang, Intensität bleibt).
 * - 3 Wochen steigend, 1 Woche leichter (≈ 65 %). Umfang steigt höchstens ≈ 10 % pro Woche.
 * - Etwa 80 % locker, 20 % hart; harte Tage nicht direkt hintereinander.
 * - Rad-Zonen in % der FTP, Lauf-Tempo aus einer 5- oder 10-km-Zeit, Schwimmen aus dem Dauertempo pro 100 m.
 * - Alle 6 Wochen ein FTP-Test (statt einer Zone-2-Ausfahrt) und ein 5-km-Testlauf (statt eines lockeren Laufs).
 */
import { t } from './i18n.js'
import { addDaysKey } from './week.js'

const round5 = (v) => Math.round(v / 5) * 5
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v))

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

/* ---------- Wettkampf ---------- */

const LONG_CAPS = {
  triathlon: { full: { bike: 300, run: 150 }, half: { bike: 180, run: 105 }, olympic: { bike: 120, run: 75 }, sprint: { bike: 90, run: 60 } },
  run: { marathon: { bike: 120, run: 150 }, half: { bike: 105, run: 110 }, '10k': { bike: 90, run: 90 }, '5k': { bike: 90, run: 70 } },
}
const SPLIT = { triathlon: { swim: 0.18, bike: 0.5, run: 0.32 }, run: { run: 0.8, bike: 0.2 }, bike: { bike: 0.85, run: 0.15 } }

function raceInfo(race) {
  const type = SPLIT[race.type] ? race.type : 'triathlon'
  const variant = race.variant ?? (type === 'triathlon' ? 'full' : type === 'run' ? 'marathon' : null)
  let caps = LONG_CAPS[type]?.[variant]
  if (type === 'bike') {
    const km = Number(race.distance) || 100
    caps = { bike: clamp(round5((km / 28) * 60 * 0.85), 90, 300), run: 60 }
  }
  const long = type === 'triathlon' ? variant === 'full' || variant === 'half' : type === 'run' ? variant === 'marathon' || variant === 'half' : true
  return { type, variant, caps: caps ?? { bike: 180, run: 105 }, taperWeeks: long ? 2 : 1, split: SPLIT[type] }
}

/* ---------- Einheiten ---------- */

const S = (sport, kind, title, duration, intensity, details) => ({ sport, kind, title, duration: round5(duration), intensity, details })

function bikeSessions(min, ctx) {
  const { phase, recovery, z, caps, race, test, raceWeek } = ctx
  if (min < 40) return []
  const out = []
  if (raceWeek) {
    out.push(S('bike', 'easy', t('Rad: Vorbelastung'), 45, 'low', t('35 min Zone 2 ({z2}), darin 3 × 1 min zügig ({thr}), 2 min locker dazwischen', { z2: z.bike.z2, thr: z.bike.threshold })))
    return out
  }
  let rest = min
  if (min >= 110) {
    const long = clamp(round5(min * 0.5), 75, caps.bike)
    const specific = phase === 'peak' && !recovery
    const racePct = race.type === 'triathlon' ? (race.variant === 'full' ? z.bike.z2 : race.variant === 'half' ? z.bike.tempo : z.bike.sweetspot) : z.bike.sweetspot
    out.push(
      S(
        'bike',
        'long',
        specific ? t('Rad: Lange Ausfahrt mit Renntempo') : t('Rad: Lange Ausfahrt'),
        long,
        'low',
        specific
          ? t('Zone 2 ({z2}), in der zweiten Hälfte 3 × 20 min im Renntempo ({race}). Verpflegung wie im Rennen testen.', { z2: z.bike.z2, race: racePct })
          : t('Gleichmäßig in Zone 2 ({z2}). Alle 20–30 min essen und trinken.', { z2: z.bike.z2 }),
      ),
    )
    rest -= long
  }
  if (!recovery && !test && rest >= 55) {
    const key =
      phase === 'base'
        ? S('bike', 'key', t('Rad: Sweet Spot'), 60, 'high', t('15 min einrollen, 3 × 10 min Sweet Spot ({ss}), 5 min locker dazwischen, 10 min ausrollen', { ss: z.bike.sweetspot }))
        : phase === 'build'
          ? ctx.week % 2
            ? S('bike', 'key', t('Rad: Schwelle'), 75, 'high', t('15 min einrollen, 2 × 20 min an der Schwelle ({thr}), 5 min locker dazwischen, 10 min ausrollen', { thr: z.bike.threshold }))
            : S('bike', 'key', t('Rad: Sweet Spot'), 75, 'high', t('15 min einrollen, 3 × 15 min Sweet Spot ({ss}), 5 min locker dazwischen, 10 min ausrollen', { ss: z.bike.sweetspot }))
          : S('bike', 'key', t('Rad: VO2max'), 65, 'high', t('20 min einrollen, 5 × 4 min VO2max ({vo2}), 4 min locker dazwischen, 10 min ausrollen', { vo2: z.bike.vo2 }))
    out.push(key)
    rest -= key.duration
  }
  while (rest >= 40) {
    const dur = rest - 90 < 40 ? Math.min(rest, 120) : 90
    out.push(S('bike', 'easy', t('Rad: Grundlage Zone 2'), dur, 'low', t('Locker in Zone 2 ({z2}), hohe Trittfrequenz (85–95 U/min)', { z2: z.bike.z2 })))
    rest -= dur
  }
  if (test) {
    const i = out.findIndex((x) => x.kind === 'easy')
    const ftpTest = S('bike', 'test', t('Rad: FTP-Test'), 60, 'high', t('20 min einrollen mit 3 × 1 min zügig, 5 min locker, 20 min so hart wie gleichmäßig möglich, 10 min ausrollen. Neue FTP = 95 % der Durchschnittswatt; danach im Plan-Tab eintragen.'))
    if (i >= 0) out[i] = ftpTest
    else out.push(ftpTest)
  }
  return out
}

function runSessions(min, ctx) {
  const { phase, recovery, z, caps, race, test, raceWeek } = ctx
  if (min < 25) return []
  const out = []
  if (raceWeek) {
    if (min >= 60) out.push(S('run', 'easy', t('Laufen: Locker'), 35, 'low', t('Locker ({easy}), du kannst dich unterhalten', { easy: z.run.easy })))
    out.push(S('run', 'easy', t('Laufen: Vorbelastung'), 30, 'low', t('20 min locker ({easy}), dann 4 × 20 s Steigerung', { easy: z.run.easy })))
    return out
  }
  let rest = min
  if (min >= 60) {
    const long = clamp(round5(min * 0.45), 45, caps.run)
    const marathonish = (race.type === 'run' && (race.variant === 'marathon' || race.variant === 'half')) || (race.type === 'triathlon' && (race.variant === 'full' || race.variant === 'half'))
    const specific = phase === 'peak' && !recovery && marathonish
    out.push(
      S(
        'run',
        'long',
        specific ? t('Laufen: Langer Lauf mit Renntempo') : t('Laufen: Langer Lauf'),
        long,
        'low',
        specific
          ? t('Locker ({easy}), im letzten Drittel 2 × 15 min im Renntempo ({mp})', { easy: z.run.easy, mp: z.run.marathon })
          : t('Gleichmäßig locker ({easy})', { easy: z.run.easy }),
      ),
    )
    rest -= long
  }
  if (!recovery && !test && rest >= 40) {
    const key =
      phase === 'base'
        ? S('run', 'easy', t('Laufen: Locker mit Steigerungen'), 45, 'low', t('35 min locker ({easy}), dann 6 × 20 s Steigerung, 1 min Gehpause', { easy: z.run.easy }))
        : phase === 'build'
          ? S('run', 'key', t('Laufen: Schwellenlauf'), 55, 'high', t('15 min einlaufen, 3 × 10 min an der Schwelle ({thr}), 2 min Trab dazwischen, 10 min auslaufen', { thr: z.run.threshold }))
          : S('run', 'key', t('Laufen: Intervalle'), 55, 'high', t('15 min einlaufen, 5 × 1000 m ({int}), 2–3 min Trab dazwischen, 10 min auslaufen', { int: z.run.interval }))
    out.push(key)
    rest -= key.duration
  }
  while (rest >= 25) {
    const dur = rest - 60 < 25 ? Math.min(rest, 75) : 50
    out.push(S('run', 'easy', t('Laufen: Locker'), dur, 'low', t('Locker ({easy}), du kannst dich unterhalten', { easy: z.run.easy })))
    rest -= dur
  }
  if (test) {
    const i = out.findIndex((x) => x.kind === 'easy')
    const runTest = S('run', 'test', t('Laufen: 5-km-Test'), 45, 'high', t('15 min einlaufen mit 3 Steigerungen, 5 km so schnell wie gleichmäßig möglich, 10 min auslaufen. Zeit danach im Plan-Tab eintragen.'))
    if (i >= 0) out[i] = runTest
    else out.push(runTest)
  }
  return out
}

function swimSessions(min, ctx) {
  const { phase, recovery, z, raceWeek } = ctx
  if (min < 25) return []
  if (raceWeek) return [S('swim', 'easy', t('Schwimmen: Locker'), 30, 'low', t('Locker einschwimmen, 4 × 50 m zügig, locker aus ({easy})', { easy: z.swim.easy }))]
  const n = clamp(Math.round(min / 50), 1, 4)
  const dur = clamp(round5(min / n), 30, 75)
  const types = phase === 'base' || recovery ? ['technique', 'endurance', 'technique', 'endurance'] : ['css', 'endurance', 'technique', 'css']
  return types.slice(0, n).map((type) =>
    type === 'css'
      ? S('swim', 'key', t('Schwimmen: CSS-Intervalle'), dur, 'high', t('400 m einschwimmen, 8–10 × 100 m im CSS-Tempo ({css}), 15 s Pause, 200 m aus', { css: z.swim.css }))
      : type === 'endurance'
        ? S('swim', 'easy', t('Schwimmen: Ausdauer'), dur, 'low', t('300 m ein, 3–4 × 400 m gleichmäßig ({easy}), 30 s Pause, 200 m aus', { easy: z.swim.easy }))
        : S('swim', 'easy', t('Schwimmen: Technik'), dur, 'low', t('300 m ein, 8 × 50 m Technikübungen, 4 × 200 m locker ({easy}), 200 m aus', { easy: z.swim.easy })),
  )
}

function strengthSessions(ctx) {
  const { phase, recovery, raceWeek, taper, strength, hours } = ctx
  if (!strength || raceWeek || taper) return []
  const n = phase === 'peak' || recovery || hours < 6 ? 1 : 2
  return Array.from({ length: n }, () =>
    S('strength', 'strength', t('Krafttraining'), 35, 'low', t('Kniebeugen, Ausfallschritte, rumänisches Kreuzheben, Wadenheben, Rumpf. 3 Sätze à 8–12 Wiederholungen, sauber statt schwer.')),
  )
}

/* ---------- Verteilung auf die Woche ---------- */

// 2 = intensiv (Intervalle, Tests), 1 = lang, 0 = locker
// Schwimm-Intervalle belasten weniger als harte Rad- oder Laufeinheiten
const load = (s) => (s.intensity === 'high' || s.kind === 'test' ? (s.sport === 'swim' ? 1 : 2) : s.kind === 'long' ? 1 : 0)

/**
 * Einheiten auf Tage legen. caps[d] = verfügbare Minuten (0 = Ruhetag), firstDay = erster erlaubter Tag.
 * Lange Einheiten auf die längsten Tage, harte Einheiten nicht an Nachbartagen, höchstens 2 Einheiten pro Tag.
 */
function placeWeek(sessions, caps, firstDay = 0) {
  const left = caps.map((c, d) => (d < firstDay ? 0 : c))
  const days = Array.from({ length: 7 }, () => [])
  const dayLoad = Array(7).fill(0)
  const near = (d) => Math.max(dayLoad[d - 1] ?? 0, dayLoad[d + 1] ?? 0)
  const placed = []
  const dropped = []
  const order = { long: 0, test: 1, key: 2, strength: 4, easy: 3 }
  const list = [...sessions].sort((a, b) => order[a.kind] - order[b.kind] || (a.kind === 'long' ? b.duration - a.duration : 0))

  const scoreFor = (s, d) => {
    const l = load(s)
    if (left[d] < Math.max(25, s.duration * 0.6) || days[d].length >= 2) return null
    if (days[d].some((x) => x.sport === s.sport)) return null
    let score = left[d] >= s.duration ? 100 : 60
    if (s.kind === 'long') score += left[d] // längster Tag
    // harte Tage nicht nebeneinander; lange Rad- und Laufeinheit am Wochenende hintereinander ist in Ordnung
    if (l === 2 && near(d) >= 1) score -= near(d) === 2 ? 90 : 50
    if (l === 1 && near(d) === 2) score -= 40
    if (l > 0 && dayLoad[d] > 0) score -= 120
    if (l === 0 && dayLoad[d] > 0) score -= 15
    if (s.kind === 'strength' && (dayLoad[d] > 0 || (dayLoad[d + 1] ?? 0) > 0)) score -= 60
    return score - days[d].length * 30
  }
  const put = (s, d) => {
    const duration = round5(Math.min(s.duration, left[d]))
    left[d] -= duration
    dayLoad[d] = Math.max(dayLoad[d], load(s))
    const item = { ...s, duration, day: d }
    days[d].push(item)
    placed.push(item)
  }
  const greedy = (s) => {
    let best = -1
    let bestScore = -Infinity
    for (let d = 0; d < 7; d++) {
      const sc = scoreFor(s, d)
      if (sc !== null && sc > bestScore) {
        bestScore = sc
        best = d
      }
    }
    if (best < 0) dropped.push(s)
    else put(s, best)
  }

  // 1. Lange Einheiten auf die längsten Tage
  list.filter((s) => s.kind === 'long').forEach(greedy)
  // 2. Harte Einheiten gemeinsam verteilen: alle Kombinationen durchprobieren, beste Gesamtwertung gewinnt
  const hard = list.filter((s) => s.kind !== 'long' && load(s) > 0).slice(0, 5)
  let bestCombo = null
  let bestTotal = -Infinity
  const tryCombo = (i, combo, total) => {
    if (i === hard.length) {
      if (total > bestTotal) {
        bestTotal = total
        bestCombo = [...combo]
      }
      return
    }
    for (let d = -1; d < 7; d++) {
      if (d === -1) {
        tryCombo(i + 1, [...combo, -1], total - 200) // weglassen nur, wenn nichts passt
        continue
      }
      // vorläufig setzen, werten, zurücknehmen
      const sc = scoreFor(hard[i], d)
      if (sc === null) continue
      const snapshot = [left[d], dayLoad[d], days[d].length]
      left[d] -= Math.min(hard[i].duration, left[d])
      dayLoad[d] = Math.max(dayLoad[d], load(hard[i]))
      days[d].push(hard[i])
      tryCombo(i + 1, [...combo, d], total + sc)
      days[d].pop()
      ;[left[d], dayLoad[d]] = snapshot
    }
  }
  tryCombo(0, [], 0)
  hard.forEach((s, i) => (bestCombo[i] >= 0 ? put(s, bestCombo[i]) : dropped.push(s)))
  // 3. Der Rest der Reihe nach
  list.filter((s) => s.kind !== 'long' && load(s) === 0).forEach(greedy)
  return { placed, dropped }
}

/* ---------- Plan ---------- */

const PHASE_LABEL = {
  get base() { return t('Grundlage') },
  get build() { return t('Aufbau') },
  get peak() { return t('Spitze') },
  get taper() { return t('Tapering') },
}
export { PHASE_LABEL }

/**
 * settings: { hours, currentHours, days: [min × 7], ftp, runTime, runDistance, swimPace, strength }
 * goal: { race, targetDate }
 * startKey: Montag der ersten Planwoche, firstDay: erster Tag in dieser Woche (heute)
 */
export function buildPlan(settings, goal, startKey, firstDay) {
  const race = raceInfo(goal.race ?? {})
  const z = zonesOf(settings)
  const caps = (settings.days ?? []).map((m) => Number(m) || 0)
  const capSum = caps.reduce((a, b) => a + b, 0)
  const peakMin = Math.min((Number(settings.hours) || 8) * 60, capSum)
  let current = clamp((Number(settings.currentHours) || (Number(settings.hours) || 8) * 0.6) * 60, 120, peakMin)

  // Wochen bis zur Rennwoche
  const raceKey = goal.targetDate
  const [ry, rm, rd] = raceKey.split('-').map(Number)
  const raceDate = new Date(Date.UTC(ry, rm - 1, rd))
  const raceDay = (raceDate.getUTCDay() + 6) % 7
  const raceWeekKey = addDaysKey(raceKey, -raceDay)
  const weeks = []
  for (let k = startKey; k <= raceWeekKey; k = addDaysKey(k, 7)) weeks.push(k)
  if (!weeks.length) return { weeks: [], zones: z, race }

  const taperWeeks = Math.min(race.taperWeeks, Math.max(0, weeks.length - 1))
  const train = weeks.length - taperWeeks // Wochen vor dem Tapering (inkl. Rennwoche wenn taper 0)
  const baseN = Math.max(train >= 6 ? 1 : 0, Math.round(train * 0.45))
  const peakN = train >= 3 ? Math.max(1, Math.round(train * 0.2)) : 0
  const buildN = Math.max(0, train - baseN - peakN)

  const out = []
  let lastLoad = current
  let loadWeeks = 0
  for (let i = 0; i < weeks.length; i++) {
    const weekKey = weeks[i]
    const isRaceWeek = i === weeks.length - 1
    const inTaper = i >= train
    const phase = inTaper ? 'taper' : i < baseN ? 'base' : i < baseN + buildN ? 'build' : 'peak'
    const recovery = !inTaper && train >= 4 && i % 4 === 3
    let minutes
    if (inTaper) minutes = isRaceWeek ? peakMin * 0.4 : peakMin * 0.65
    else if (recovery) minutes = lastLoad * 0.65
    else {
      // linear zur Spitze hin, höchstens +10 % gegenüber der letzten Belastungswoche
      const progress = train > 1 ? i / Math.max(1, train - 1) : 1
      const wanted = current + (peakMin - current) * progress
      minutes = loadWeeks === 0 ? Math.min(wanted, current) : Math.min(wanted, lastLoad * 1.1)
      lastLoad = minutes
      loadWeeks++
    }
    const first = i === 0 ? firstDay : 0
    const capLeft = caps.reduce((a, c, d) => a + (d >= first ? c : 0), 0)
    if (i === 0 && capSum) minutes *= capLeft / capSum
    if (isRaceWeek) minutes = Math.min(minutes, caps.slice(0, raceDay).reduce((a, b) => a + b, 0) * 0.8)

    const test = !inTaper && i % 6 === 5
    const ctx = { phase, recovery, z, caps: race.caps, race, test, raceWeek: isRaceWeek, taper: inTaper && !isRaceWeek, week: i, strength: settings.strength !== false, hours: (Number(settings.hours) || 8) }
    const strength = strengthSessions(ctx)
    const endurance = Math.max(0, minutes - strength.reduce((a, s) => a + s.duration, 0))
    const sessions = [
      ...bikeSessions(endurance * (race.split.bike ?? 0), ctx),
      ...runSessions(endurance * (race.split.run ?? 0), ctx),
      ...swimSessions(endurance * (race.split.swim ?? 0), ctx),
      ...strength,
    ]
    const weekCaps = isRaceWeek ? caps.map((c, d) => (d >= raceDay ? 0 : c)) : caps
    const { placed, dropped } = placeWeek(sessions, weekCaps, first)
    if (isRaceWeek) {
      placed.push({ sport: race.type === 'run' ? 'run' : race.type === 'bike' ? 'bike' : 'other', kind: 'race', title: t('Wettkampf'), duration: 60, intensity: 'high', details: t('Dein Ziel. Viel Erfolg!'), day: raceDay, race: true })
    }
    out.push({ weekKey, phase, recovery, test, minutes: Math.round(placed.filter((s) => !s.race).reduce((a, s) => a + s.duration, 0)), sessions: placed, dropped })
  }
  return { weeks: out, zones: z, race }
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
