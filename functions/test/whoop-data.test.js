import test from 'node:test'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import { buildDays, cycleDay, mergeDays, validSignature } from '../whoop-data.js'

// Beispielwerte aus der WHOOP-Doku (v2)
const cycle = { id: 93845, start: '2022-04-24T02:25:44.774Z', end: '2022-04-24T10:25:44.774Z', timezone_offset: '-05:00', score_state: 'SCORED', score: { strain: 5.2951527, kilojoule: 8288.297, average_heart_rate: 68, max_heart_rate: 141 }, step_count: 8234 }
const sleep = { id: 'ecfc6a15-4661-442f-a9a4-f160dd7afae8', cycle_id: 93845, start: '2022-04-24T02:25:44.774Z', end: '2022-04-24T10:25:44.774Z', timezone_offset: '-05:00', nap: false, score_state: 'SCORED', score: { stage_summary: { total_in_bed_time_milli: 30272735, total_awake_time_milli: 1403507, total_no_data_time_milli: 0, total_light_sleep_time_milli: 14905851, total_slow_wave_sleep_time_milli: 6630370, total_rem_sleep_time_milli: 5879573 }, respiratory_rate: 16.11328125, sleep_performance_percentage: 98, sleep_efficiency_percentage: 91.69533848 } }
const recovery = { cycle_id: 93845, sleep_id: sleep.id, score_state: 'SCORED', score: { user_calibrating: false, recovery_score: 44, resting_heart_rate: 64, hrv_rmssd_milli: 31.813562, spo2_percentage: 95.6875, skin_temp_celsius: 33.7 } }

test('Zyklus zählt zum Tag nach dem Einschlafen', () => {
  // Start 21:25 Ortszeit (-05:00) am 23.4. → Tag 24.4.
  assert.equal(cycleDay(cycle), '2022-04-24')
  assert.equal(cycleDay({ start: '2022-04-24T06:10:00Z', timezone_offset: '-05:00' }), '2022-04-24')
  assert.equal(cycleDay({ start: '2026-12-31T22:30:00Z', timezone_offset: '+01:00' }), '2027-01-01')
})

test('Tageswerte aus Zyklus, Schlaf und Erholung', () => {
  const d = buildDays({ cycles: [cycle], sleeps: [sleep], recoveries: [recovery] })['2022-04-24']
  assert.equal(d.strain, 5.3)
  assert.equal(d.kcal, 1981)
  assert.equal(d.steps, 8234)
  assert.equal(d.recovery, 44)
  assert.equal(d.hrv, 32)
  assert.equal(d.rhr, 64)
  assert.equal(d.spo2, 95.7)
  assert.equal(d.sleep.asleepMin, 481)
  assert.equal(d.sleep.performance, 98)
  assert.equal(d.sleep.deepMin, 111)
  assert.ok(!('calibrating' in d))
})

test('Nickerchen und ungewertete Einträge zählen nicht', () => {
  const days = buildDays({ sleeps: [{ ...sleep, nap: true }], cycles: [{ ...cycle, score_state: 'PENDING_SCORE' }] })
  assert.deepEqual(days, {})
})

test('Zusammenführen behält höchstens 90 Tage', () => {
  const old = Object.fromEntries(Array.from({ length: 95 }, (_, i) => [`2026-0${1 + Math.floor(i / 28)}-${String((i % 28) + 1).padStart(2, '0')}`, { hrv: i }]))
  const m = mergeDays(old, { '2026-12-31': { hrv: 1 } })
  assert.equal(Object.keys(m).length, 90)
  assert.ok(m['2026-12-31'])
})

test('Webhook-Signatur', () => {
  const body = Buffer.from('{"user_id":10129,"id":"abc","type":"sleep.updated"}')
  const ts = '1735689600000'
  const sig = crypto.createHmac('sha256', 'geheim').update(ts + body.toString()).digest('base64')
  assert.ok(validSignature(body, ts, sig, 'geheim'))
  assert.ok(!validSignature(body, ts, sig, 'falsch'))
  assert.ok(!validSignature(body, '1', sig, 'geheim'))
})
