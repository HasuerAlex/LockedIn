/*
 * Fueling-Rechner: Kohlenhydrate, Flüssigkeit und Natrium für eine Einheit oder ein Rennen.
 *
 * Richtwerte aus der Sporternährung (keine medizinische Beratung):
 * - Unter ~75 min reichen die Glykogenspeicher; bei harten Einheiten hilft eine kleine Menge.
 * - Danach je nach Dauer 30–60 g/h, bei langen oder harten Einheiten bis 90 g/h (Glukose + Fruktose),
 *   mit gut trainiertem Darm auch mehr. Die erste Stunde braucht etwa die Hälfte.
 * - Trinken nach Temperatur (grob 400–800 ml/h), Natrium ~500 mg pro Liter, bei salzigem Schweiß mehr.
 * - Koffein (optional, Wettkampf): rund 3 mg/kg, ein Teil vor dem Start, der Rest später im Rennen.
 */

import { t } from './i18n.js'

export const INTENSITY = {
  get low() { return t('Locker') },
  get high() { return t('Intensiv') },
}
export const TEMPS = {
  get cold() { return t('Kalt') },
  get mild() { return t('Mild') },
  get hot() { return t('Heiß') },
}
export const GUT = {
  low: { get label() { return t('Wenig') }, get hint() { return t('bisher kaum unterwegs gegessen') }, max: 60 },
  normal: { get label() { return t('Normal') }, get hint() { return t('regelmäßig 60–90 g/h vertragen') }, max: 90 },
  high: { get label() { return t('Viel') }, get hint() { return t('gezielt auf über 90 g/h trainiert') }, max: 120 },
}

export const DEFAULT_PRODUCTS = {
  gel: { name: 'Gel', carbs: 25 },
  drink: { name: 'Sportgetränk', carbs: 30, ml: 500 },
  bar: { name: 'Riegel', carbs: 40 },
}

const FLUID = { cold: 400, mild: 600, hot: 800 } // ml pro Stunde
const round5 = (v) => Math.round(v / 5) * 5

/** Ziel in g/h nach der ersten Stunde */
function baseTarget({ race, intensity, hours, double }) {
  const hard = race || intensity === 'high'
  const base = hard ? (hours < 1.25 ? 30 : hours < 2.5 ? 60 : 90) : hours < 1.5 ? 0 : hours < 2.5 ? 30 : hours < 4 ? 45 : 60
  // Zwei Einheiten am Tag: die Speicher müssen für beide reichen → immer mehr als an einem Tag mit nur einer Einheit
  return double ? Math.max(base + 15, 30) : base
}

/** Gewicht verschiebt den Bedarf leicht: leichtere Athlet:innen verbrauchen weniger */
const weightFactor = (kg) => (kg < 60 ? 0.8 : kg > 80 ? 1.1 : 1)

/**
 * Plan berechnen.
 * input: { race, intensity, temp, hours, double (weitere Einheit am selben Tag), weight, gut, salty, caffeine, use: { gel, drink, bar }, products }
 */
export function calcFueling(input) {
  const { race, temp, hours, weight, gut, salty, caffeine, products, use } = input
  const max = GUT[gut]?.max ?? 90
  const target = Math.min(max, round5(baseTarget(input) * weightFactor(weight || 70)))
  const fluidPerHour = Math.round((FLUID[temp] ?? 600) * (weight > 85 ? 1.1 : weight && weight < 55 ? 0.9 : 1) / 50) * 50
  const sodiumPerL = salty ? 900 : temp === 'hot' ? 700 : 500
  const sodiumPerHour = Math.round(((fluidPerHour / 1000) * sodiumPerL) / 50) * 50

  // Stunde für Stunde; die letzte ggf. nur anteilig
  const rows = []
  const fullHours = Math.ceil(hours)
  for (let i = 0; i < fullHours; i++) {
    const share = Math.min(1, hours - i) // z. B. 0,5 für die letzte halbe Stunde
    const perHour = i === 0 && !input.double ? round5(target / 2) : target // an Tagen mit zwei Einheiten schon ab der ersten Stunde voll
    const carbs = round5(perHour * share)
    const fluid = Math.round((fluidPerHour * share) / 50) * 50
    const sodium = Math.round((fluid / 1000) * sodiumPerL / 50) * 50
    rows.push({ hour: i + 1, share, carbs, fluid, sodium })
  }
  const drink = distribute(rows, products, use, max)
  const total = rows.reduce((a, r) => ({ carbs: a.carbs + r.carbs, fluid: a.fluid + r.fluid, sodium: a.sodium + r.sodium }), { carbs: 0, fluid: 0, sodium: 0 })

  // Vorher und nachher (g pro kg Körpergewicht)
  const w = weight || 70
  const loading = race
    ? hours >= 1.5
      ? { text: '36–48 h vor dem Start', perKg: [10, 12] }
      : { text: 'am Tag vor dem Start', perKg: [7, 8] }
    : { text: 'am Tag davor und danach', perKg: hours >= 3 ? [6, 8] : hours >= 1.5 ? [5, 7] : [3, 5] }
  const before = { hoursBefore: '2–3 h vorher', carbs: [round5(1 * w), round5(2 * w)] }
  const after = hours >= 1.5 ? { carbs: round5(1.2 * w), protein: round5(0.3 * w) } : { carbs: round5(0.6 * w), protein: round5(0.3 * w) }
  const caf = race && caffeine ? { total: round5(3 * w), before: round5(1.5 * w), during: hours >= 2.5 ? round5(1.5 * w) : 0 } : null

  return { target, max, fluidPerHour, sodiumPerL, sodiumPerHour, rows, total, drink, loading: { ...loading, grams: loading.perKg.map((g) => round5(g * w)) }, before, after, caffeine: caf, capped: target === max && baseTarget(input) * weightFactor(w) > max }
}

/**
 * Produkte über die ganze Einheit verteilen statt jede Stunde gleich:
 * - Alles nur in ganzen Stück: ganze Gels, ganze Riegel, ganze Flaschen. Keine Anteile.
 * - Das Getränk läuft nebenher; eine neue Flasche kommt dazu, sobald die Trinkmenge eine volle Flasche erreicht.
 * - Gels und Riegel: Was in einer Stunde fehlt oder zu viel ist, wandert in die nächste.
 * - Die Stunden wechseln sich ab, womit sie beginnen (z. B. Riegel + Gel, dann 2 Gels), Riegel höchstens 1 pro Stunde
 *   und nicht in der ersten.
 */
function distribute(rows, products, use, max = Infinity) {
  const drinkOn = use.drink && products.drink.ml > 0
  const solids = ['bar', 'gel'].filter((k) => use[k])
  // Ganze Flaschen: eine neue Flasche, sobald die getrunkene Menge die nächste volle Flasche erreicht
  let fluidSoFar = 0
  let bottlesSoFar = 0
  let deficit = 0
  let turn = 0
  for (const r of rows) {
    r.sip = Boolean(drinkOn && r.carbs > 0)
    r.bottles = 0
    if (r.sip) {
      fluidSoFar += r.fluid
      const due = Math.max(1, Math.round(fluidSoFar / products.drink.ml))
      r.bottles = due - bottlesSoFar
      bottlesSoFar = due
    }
    r.drinkCarbs = r.bottles * products.drink.carbs
    deficit += r.carbs - r.drinkCarbs
    const order = solids.map((_, i) => solids[(turn + i) % solids.length])
    const counts = {}
    for (let guard = 0; guard < 12; guard++) {
      const k = order.find((kind) => {
        if (kind === 'bar' && (r.hour === 1 || counts.bar)) return false
        const inHour = r.drinkCarbs + Object.entries(counts).reduce((a, [k2, c]) => a + c * products[k2].carbs, 0)
        if (inHour + products[kind].carbs > max * Math.max(r.share, 0.5) + 15) return false // nicht über das, was der Darm pro Stunde verträgt
        return deficit >= products[kind].carbs * 0.6
      })
      if (!k) break
      counts[k] = (counts[k] ?? 0) + 1
      deficit -= products[k].carbs
    }
    r.items = Object.entries(counts).map(([kind, count]) => ({ kind, count, carbs: count * products[kind].carbs }))
    r.solidCarbs = r.items.reduce((a, it) => a + it.carbs, 0)
    r.intake = r.solidCarbs + r.drinkCarbs // tatsächlich eingenommen, nur ganze Stück und Flaschen
    if (r.items.length) turn++
  }
  return { bottles: bottlesSoFar, ml: products.drink.ml, carbs: bottlesSoFar * products.drink.carbs }
}

/** Einnahmeplan alle 20 Minuten (0:20, 0:40, 1:00 …): verteilt die Produkte jeder Stunde auf ihre Zeitpunkte */
export function schedule(rows, hours) {
  const end = hours * 60
  const slots = []
  rows.forEach((r) => {
    const times = [20, 40, 60].map((m) => (r.hour - 1) * 60 + m).filter((t) => t <= end)
    if (!times.length || (!r.items.length && !r.sip)) return
    const pieces = []
    for (const it of r.items) for (let i = 0; i < it.count; i++) pieces.push(it.kind)
    const sip = r.sip
    times.forEach((t, i) => slots.push({ minute: t, pieces: pieces.filter((_, j) => j % times.length === i), sip }))
  })
  return slots
}

export const fmtClock = (min) => `${Math.floor(min / 60)}:${String(Math.round(min % 60)).padStart(2, '0')}`
