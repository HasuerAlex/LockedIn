/*
 * WHOOP-Daten in Tageswerte umrechnen (ohne Netz und ohne Firebase, damit es sich testen lässt).
 * Quelle: WHOOP API v2 (developer.whoop.com) – Cycles, Recoveries, Sleeps.
 */
import crypto from 'node:crypto'

/** Signatur eines Webhooks prüfen: base64(HMAC-SHA256(Client-Secret, Zeitstempel + roher Body)) */
export function validSignature(rawBody, timestamp, signature, secret) {
  if (!rawBody || !timestamp || !signature || !secret) return false
  const expected = crypto.createHmac('sha256', secret).update(String(timestamp) + rawBody.toString('utf8')).digest('base64')
  const a = Buffer.from(expected)
  const b = Buffer.from(String(signature))
  return a.length === b.length && crypto.timingSafeEqual(a, b)
}

/** „-05:00“ → Minuten */
const offsetMinutes = (tz) => {
  const m = /^([+-])(\d{2}):?(\d{2})$/.exec(tz || '')
  return m ? (m[1] === '-' ? -1 : 1) * (Number(m[2]) * 60 + Number(m[3])) : 0
}

/** Kalendertag (YYYY-MM-DD) in der Ortszeit des Nutzers, optional um Stunden verschoben */
export function localDay(iso, tz, shiftHours = 0) {
  const t = new Date(iso).getTime() + (offsetMinutes(tz) + shiftHours * 60) * 60000
  return new Date(t).toISOString().slice(0, 10)
}

/**
 * Tag eines WHOOP-Zyklus: Ein Zyklus beginnt mit dem Einschlafen am Vorabend.
 * +12 h macht daraus den Tag nach dem Aufwachen (23:00 → nächster Tag, 01:00 → gleicher Tag).
 */
export const cycleDay = (cycle) => localDay(cycle.start, cycle.timezone_offset, 12)

const minutes = (ms) => (Number.isFinite(ms) ? Math.round(ms / 60000) : null)
const round = (v, d = 0) => (Number.isFinite(v) ? Math.round(v * 10 ** d) / 10 ** d : null)
const scored = (x) => x && x.score_state === 'SCORED' && x.score

/** Aus Zyklen, Erholungen und Schlaf die Werte pro Tag bauen */
export function buildDays({ cycles = [], recoveries = [], sleeps = [] }) {
  const days = {}
  const dayOfCycle = new Map()
  const day = (key) => (days[key] ??= {})

  for (const c of cycles) {
    const key = cycleDay(c)
    dayOfCycle.set(String(c.id), key)
    const s = scored(c)
    if (!s) continue
    Object.assign(day(key), {
      strain: round(s.strain, 1),
      kcal: Number.isFinite(s.kilojoule) ? Math.round(s.kilojoule / 4.184) : null,
      avgHr: round(s.average_heart_rate),
      maxHr: round(s.max_heart_rate),
      ...(Number.isFinite(c.step_count) ? { steps: c.step_count } : {}),
    })
  }

  // Hauptschlaf (kein Nickerchen) – dem Zyklus zugeordnet, sonst dem Aufwachtag
  const sleepDay = new Map()
  for (const sl of sleeps) {
    if (sl.nap) continue
    const key = (sl.cycle_id != null && dayOfCycle.get(String(sl.cycle_id))) || localDay(sl.end, sl.timezone_offset)
    sleepDay.set(String(sl.id), key)
    const s = scored(sl)
    if (!s) continue
    const st = s.stage_summary || {}
    const inBed = st.total_in_bed_time_milli
    const asleep = Number.isFinite(inBed) ? inBed - (st.total_awake_time_milli || 0) - (st.total_no_data_time_milli || 0) : null
    day(key).sleep = {
      asleepMin: minutes(asleep),
      inBedMin: minutes(inBed),
      performance: round(s.sleep_performance_percentage),
      efficiency: round(s.sleep_efficiency_percentage),
      respiratoryRate: round(s.respiratory_rate, 1),
      lightMin: minutes(st.total_light_sleep_time_milli),
      deepMin: minutes(st.total_slow_wave_sleep_time_milli),
      remMin: minutes(st.total_rem_sleep_time_milli),
      awakeMin: minutes(st.total_awake_time_milli),
      start: sl.start,
      end: sl.end,
    }
  }

  for (const r of recoveries) {
    const s = scored(r)
    if (!s) continue
    const key = (r.cycle_id != null && dayOfCycle.get(String(r.cycle_id))) || (r.sleep_id != null && sleepDay.get(String(r.sleep_id)))
    if (!key) continue
    Object.assign(day(key), {
      recovery: round(s.recovery_score),
      hrv: round(s.hrv_rmssd_milli),
      rhr: round(s.resting_heart_rate),
      ...(Number.isFinite(s.spo2_percentage) ? { spo2: round(s.spo2_percentage, 1) } : {}),
      ...(Number.isFinite(s.skin_temp_celsius) ? { skinTemp: round(s.skin_temp_celsius, 1) } : {}),
      calibrating: Boolean(s.user_calibrating) || undefined,
    })
  }

  for (const d of Object.values(days)) for (const k of Object.keys(d)) if (d[k] === undefined) delete d[k]
  return days
}

/** Neue Tageswerte einmischen und nur die letzten `keep` Tage behalten */
export function mergeDays(old = {}, fresh = {}, keep = 90) {
  const all = { ...old }
  for (const [k, v] of Object.entries(fresh)) all[k] = { ...(all[k] || {}), ...v }
  const keys = Object.keys(all).sort().slice(-keep)
  return Object.fromEntries(keys.map((k) => [k, all[k]]))
}
