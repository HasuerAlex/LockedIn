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

/** Arten von Produkten. Getränke trinkt man laufend, alles andere nimmt man als ganzes Stück. */
export const PRODUCT_TYPES = {
  gel: { get label() { return t('Gel') }, carbs: 25 },
  bar: { get label() { return t('Riegel') }, carbs: 40 },
  chew: { get label() { return t('Sonstiges') }, carbs: 20 },
  drink: { get label() { return t('Getränk') }, carbs: 30, ml: 500 },
}

/** Was du dabeihast. Ältere Einstellungen (products + use) werden einmalig übernommen. */
export function itemsOf(settings = {}) {
  if (Array.isArray(settings.items)) return settings.items
  const products = { ...DEFAULT_PRODUCTS, ...settings.products }
  const use = { gel: true, drink: true, bar: false, ...settings.use }
  const list = []
  if (use.drink) list.push({ id: 'drink', type: 'drink', name: products.drink.name, carbs: products.drink.carbs, ml: products.drink.ml, count: 2 })
  if (use.gel) list.push({ id: 'gel', type: 'gel', name: products.gel.name, carbs: products.gel.carbs, count: 4 })
  if (use.bar) list.push({ id: 'bar', type: 'bar', name: products.bar.name, carbs: products.bar.carbs, count: 2 })
  return list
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
 * input: { race, intensity, temp, hours, double (weitere Einheit am selben Tag), weight, gut, salty, caffeine, items (was du dabeihast) }
 */
export function calcFueling(input) {
  const { race, temp, hours, weight, gut, salty, caffeine, items = [] } = input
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
    rows.push({ hour: i + 1, share, perHour, carbs, fluid, sodium })
  }
  const plan = planIntake({ rows, items, hours, fluidPerHour, max })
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

  return { target, max, fluidPerHour, sodiumPerL, sodiumPerHour, rows, total, plan, loading: { ...loading, grams: loading.perKg.map((g) => round5(g * w)) }, before, after, caffeine: caf, capped: target === max && baseTarget(input) * weightFactor(w) > max }
}

/**
 * Einnahmeplan aus dem, was du dabeihast. Nur ganze Stück, jedes mit eigener Uhrzeit:
 * - Getränke trinkst du laufend; die nächste Flasche kommt dran, sobald die vorige leer ist
 *   (nach Trinkmenge pro Stunde). Eine Flasche wird nur geöffnet, wenn bis zum Ende mindestens die Hälfte davon getrunken wird.
 * - Gels, Riegel und Sonstiges kommen, sobald mindestens 10 g fehlen (lieber ein ganzes Stück mehr als zu wenig),
 *   frühestens nach 15 min, mit mindestens 15 min Abstand, nicht in den letzten 10 min.
 *   Riegel erst ab 30 min und nicht in der letzten Dreiviertelstunde; früh eher Riegel, später eher Gels.
 * - In 60 Minuten nie mehr als das beim Darm-Training angegebene Maximum; große Stücke mit mehr Abstand.
 * - Reicht es trotzdem nicht: fehlen Produkte, schlägt der Plan vor, wie viele mehr; sonst bremst das Darm-Limit (limited).
 */
function planIntake({ rows, items, hours, fluidPerHour, max }) {
  const end = Math.round(hours * 60)
  const needsCarbs = rows.some((r) => r.perHour > 0)
  // Ziel bis Minute m
  const targetAt = (m) => {
    let sum = 0
    for (const r of rows) {
      const from = (r.hour - 1) * 60
      const mins = Math.max(0, Math.min(m, end, from + 60) - from)
      sum += (r.perHour / 60) * mins
    }
    return sum
  }

  const stock = new Map(items.map((it) => [it.id, Math.max(0, Math.floor(Number(it.count) || 0))]))
  const events = []

  // Getränke: Flasche für Flasche
  const bottles = []
  if (needsCarbs && fluidPerHour > 0) {
    let start = 0
    for (const it of items.filter((x) => x.type === 'drink' && Number(x.ml) > 0)) {
      const dur = (Number(it.ml) / fluidPerHour) * 60
      while (stock.get(it.id) > 0 && start + dur / 2 <= end) {
        bottles.push({ start, end: start + dur, carbs: Number(it.carbs) || 0 })
        stock.set(it.id, stock.get(it.id) - 1)
        events.push({ minute: Math.round(start), type: 'drink', id: it.id, name: it.name, carbs: Number(it.carbs) || 0, ml: Number(it.ml) })
        start += dur
      }
    }
  }
  const drinkAt = (m) => bottles.reduce((a, b) => a + b.carbs * Math.max(0, Math.min(1, (Math.min(m, end) - b.start) / (b.end - b.start))), 0)
  const drinkEnd = bottles.length ? bottles[bottles.length - 1].end : 0
  if (bottles.length && drinkEnd < end - 10) events.push({ minute: Math.round(drinkEnd), type: 'water' })

  // Feste Sachen
  const solids = []
  let solidSum = 0
  let last = -Infinity
  let turn = 0
  if (needsCarbs) {
    for (let m = 15; m <= end - 10; m += 5) {
      if (m - last < 15) continue
      const sinceLast = m - last
      const ahead = Math.min(end, m + 10)
      const deficit = targetAt(ahead) - drinkAt(ahead) - solidSum
      const inWindow = solids.filter((x) => x.minute > m - 60).reduce((a, x) => a + x.carbs, 0) + (drinkAt(m) - drinkAt(Math.max(0, m - 60)))
      const ok = items.filter((it) => {
        const c = Number(it.carbs) || 0
        if (it.type === 'drink' || !(stock.get(it.id) > 0) || c <= 0) return false
        if (it.type === 'bar' && (m < 30 || m > end - 45)) return false
        if (sinceLast < Math.min(20, (c / max) * 60)) return false // gleichmäßig verteilen statt Stücke zu ballen
        // Lieber ein ganzes Stück zu viel als zu wenig: es reicht, wenn mindestens 10 g fehlen.
        // Obergrenze ist allein das Darm-Training (z. B. 90 g in 60 Minuten).
        if (deficit < Math.min(c * 0.6, 10)) return false
        return inWindow + c <= max
      })
      if (!ok.length) continue
      // früh lieber Riegel, später Gels; jedes dritte Mal die andere Sorte für Abwechslung
      const pref = m < end * 0.6 ? ['bar', 'chew', 'gel'] : ['gel', 'chew', 'bar']
      const types = [...new Set(ok.map((it) => it.type))].sort((a, b) => pref.indexOf(a) - pref.indexOf(b))
      const type = types.length > 1 && turn % 3 === 2 ? types[1] : types[0]
      const pick = ok.filter((it) => it.type === type).sort((a, b) => stock.get(b.id) - stock.get(a.id))[0]
      stock.set(pick.id, stock.get(pick.id) - 1)
      const carbs = Number(pick.carbs) || 0
      solids.push({ minute: m, carbs })
      solidSum += carbs
      last = m
      turn++
      events.push({ minute: m, type: pick.type, id: pick.id, name: pick.name, carbs })
    }
  }
  events.sort((a, b) => a.minute - b.minute || (a.type === 'drink' ? -1 : 1))

  // Stunde für Stunde aus dem Plan
  for (const r of rows) {
    const from = (r.hour - 1) * 60
    const to = from + 60
    r.events = events.filter((e) => e.minute >= from && e.minute < to && e.type !== 'water')
    r.intake = Math.round(drinkAt(Math.min(to, end)) - drinkAt(from) + solids.filter((x) => x.minute >= from && x.minute < to).reduce((a, x) => a + x.carbs, 0))
    r.sip = bottles.some((b) => b.start < to && b.end > from)
  }

  const intake = Math.round(drinkAt(end) + solidSum)
  const target = Math.round(targetAt(end))
  const shortfall = Math.max(0, target - intake)
  // Vorschlag, womit sich die Lücke am einfachsten füllen lässt
  let need = null
  const solidsLeft = items.some((it) => it.type !== 'drink' && stock.get(it.id) > 0)
  if (shortfall >= 15 && !solidsLeft) {
    const solidItems = items.filter((it) => it.type !== 'drink' && Number(it.carbs) > 0)
    const best = solidItems.find((it) => it.type === 'gel') ?? solidItems[0]
    const carbs = best ? Number(best.carbs) : PRODUCT_TYPES.gel.carbs
    need = { name: best ? best.name : 'Gel', count: Math.max(1, Math.round(shortfall / carbs)) }
  }
  const leftover = items.filter((it) => stock.get(it.id) > 0).map((it) => ({ name: it.name, count: stock.get(it.id), type: it.type }))
  return { events, intake, target, shortfall, need, leftover, needsCarbs, limited: shortfall >= 15 && solidsLeft }
}

export const fmtClock = (min) => `${Math.floor(min / 60)}:${String(Math.round(min % 60)).padStart(2, '0')}`
