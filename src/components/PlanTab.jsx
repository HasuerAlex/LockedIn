import { useState } from 'react'
import { CalendarRange, Minus, Plus, Sparkles, Trash2, X, Waves, Bike, Footprints, FlaskConical } from 'lucide-react'
import { fmtDate, fromKey, mondayOf, toKey, uid, WEEKDAYS_LONG, fmtDuration } from '../lib/utils'
import { buildPlan, parseTime, PHASE_LABEL, zonesOf } from '../lib/trainingPlan'
import { activeIn } from '../lib/week'
import TimeWheel from './TimeWheel'
import { raceLabel, raceOf } from '../lib/races'
import { t } from '../lib/i18n'

export const DEFAULT_PLAN_SETTINGS = {
  hours: 8,
  currentHours: 5,
  days: [0, 60, 60, 60, 45, 180, 120],
  ftp: '',
  runTime: '',
  runDistance: '5k',
  swimPace: '',
  strength: true,
}
const DAY_OPTIONS = [0, 30, 45, 60, 75, 90, 120, 150, 180, 240, 300, 360]
const PHASE_TONE = { base: 'bg-heat-1', build: 'bg-heat-2', peak: 'bg-heat-3', taper: 'bg-heat-4' }

/**
 * Trainingsplan: Einstellungen links, Überblick rechts.
 * Der Plan ist freiwillig: Erst „Plan erstellen“ trägt Einheiten (mit plan: true) in den Kalender ein.
 * Neu berechnen ersetzt nur offene Plan-Einheiten ab heute; eigene und erledigte Einheiten bleiben.
 */
export default function PlanTab({ goal, today, plans, setPlans, recurring, recurringState, setRecurringState, planState, setPlanState, onDeleted, goToTraining }) {
  const [draft, setDraft] = useState(() => ({ ...DEFAULT_PLAN_SETTINGS, ...planState?.settings }))
  const set = (patch) => setDraft((d) => ({ ...d, ...patch }))
  const race = raceOf(goal)
  const isTri = race.type === 'triathlon'

  const todayKey = toKey(today)
  const startKey = toKey(mondayOf(today))
  const firstDay = (today.getDay() + 6) % 7
  const goalOk = goal?.targetDate && goal.targetDate > todayKey

  const noDays = draft.days.every((m) => !m)
  const valid = goalOk && !noDays

  // offene Plan-Einheiten ab heute entfernen
  const withoutOpenPlan = (p) => {
    const next = { ...p }
    for (const k of Object.keys(next)) {
      if (k < startKey) continue
      next[k] = (next[k] ?? []).filter((s) => !(s.plan && !s.done && (k > startKey || s.day >= firstDay)))
    }
    return next
  }

  const isOpen = (k, s) => !s.done && (k > startKey || s.day >= firstDay)

  const apply = () => {
    if (!valid) return
    const result = buildPlan(draft, { ...goal, race }, startKey, firstDay)
    const before = { plans, recurringState, planState }
    const next = withoutOpenPlan(plans)
    let stash
    let nextRecState = recurringState

    // Bei jedem Erstellen und Neuberechnen: eigene offene Einheiten ab heute wegräumen.
    // Sie kommen in den Zwischenspeicher (zusätzlich zu dem, was schon drin ist) und beim Löschen zurück.
    const old = planState?.stash ?? { sessions: {}, skipped: {} }
    stash = { sessions: { ...old.sessions }, skipped: { ...old.skipped } }
    for (const k of Object.keys(next)) {
      if (k < startKey) continue
      const own = next[k].filter((s) => !s.plan && isOpen(k, s))
      if (!own.length) continue
      stash.sessions[k] = [...(stash.sessions[k] ?? []), ...own]
      next[k] = next[k].filter((s) => !own.includes(s))
    }
    nextRecState = { ...recurringState }
    for (const w of result.weeks) {
      const state = { ...(nextRecState[w.weekKey] ?? {}) }
      const ids = recurring.filter(activeIn(w.weekKey)).filter((r) => !state[r.id] && (w.weekKey > startKey || r.day >= firstDay)).map((r) => r.id)
      if (!ids.length) continue
      ids.forEach((id) => (state[id] = 'skipped'))
      nextRecState[w.weekKey] = state
      stash.skipped[w.weekKey] = [...new Set([...(stash.skipped[w.weekKey] ?? []), ...ids])]
    }

    for (const w of result.weeks) {
      const add = w.sessions.map((s) => ({
        id: uid(),
        day: s.day,
        sport: s.sport,
        title: s.title,
        duration: s.duration,
        intensity: s.intensity,
        kind: s.kind,
        details: s.details,
        distance: null,
        start: null,
        done: false,
        plan: true,
      }))
      next[w.weekKey] = [...(next[w.weekKey] ?? []), ...add]
    }
    setPlans(next)
    if (nextRecState !== recurringState) setRecurringState(nextRecState)
    setPlanState({
      settings: draft,
      createdAt: todayKey,
      raceKey: goal.targetDate,
      stash,
      weeks: result.weeks.map(({ weekKey, phase, recovery, test, minutes }) => ({ weekKey, phase, recovery, test, minutes })),
    })
    onDeleted(before.planState ? t('Plan neu berechnet') : t('Plan in den Kalender übernommen'), () => {
      setPlans(before.plans)
      setRecurringState(before.recurringState)
      setPlanState(before.planState ?? null)
    })
  }

  const remove = () => {
    const before = { plans, recurringState, planState }
    const stash = planState?.stash ?? { sessions: {}, skipped: {} }
    // Plan-Einheiten ab heute raus, weggeräumte eigene Einheiten wieder rein
    const next = withoutOpenPlan(plans)
    for (const [k, list] of Object.entries(stash.sessions)) {
      const ids = new Set((next[k] ?? []).map((s) => s.id))
      next[k] = [...(next[k] ?? []), ...list.filter((s) => !ids.has(s.id))]
    }
    const nextRecState = { ...recurringState }
    for (const [w, ids] of Object.entries(stash.skipped)) {
      const state = { ...(nextRecState[w] ?? {}) }
      ids.forEach((id) => state[id] === 'skipped' && delete state[id])
      nextRecState[w] = state
    }
    setPlans(next)
    setRecurringState(nextRecState)
    setPlanState(null)
    onDeleted(t('Plan gelöscht, deine eigenen Einheiten sind zurück'), () => {
      setPlans(before.plans)
      setRecurringState(before.recurringState)
      setPlanState(before.planState)
    })
  }

  const stashCount = planState?.stash
    ? Object.values(planState.stash.sessions).reduce((a, l) => a + l.length, 0) + Object.values(planState.stash.skipped).reduce((a, l) => a + l.length, 0)
    : 0

  return (
    <div className="space-y-6">
      <div className="px-1">
        <h1 className="text-title-2 font-bold">{t('Trainingsplan')}</h1>
        <p className="text-subhead text-label-2">{t('Ein Plan bis zu deinem Ziel, mit Schwimmen, Rad und Laufen. Er landet als Einheiten in deinem Kalender.')}</p>
      </div>

      {!goalOk ? (
        <div className="rounded-3xl bg-surface p-6 text-center">
          <CalendarRange className="mx-auto size-8 text-label-2" aria-hidden />
          <p className="mt-2 text-headline font-semibold">{t('Zuerst ein Ziel festlegen')}</p>
          <p className="text-subhead text-label-2">{t('Der Plan rechnet bis zu deinem Wettkampf. Leg im Training ein Ziel mit Datum in der Zukunft fest.')}</p>
          <button onClick={goToTraining} className="mt-3 inline-flex h-11 items-center gap-2 rounded-full bg-label px-4 font-semibold text-on-label hover:opacity-85">
            <CalendarRange className="size-4" aria-hidden /> {t('Zum Training')}
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-6 lg:grid-cols-[400px_minmax(0,1fr)]">
          {/* Einstellungen */}
          <section aria-labelledby="plan-settings-title" className="space-y-5 rounded-3xl bg-surface p-5">
            <div>
              <h2 id="plan-settings-title" className="text-headline font-semibold">
                {t('Dein Ziel')}
              </h2>
              <p className="text-subhead text-label-2">
                {raceLabel(race)} · {fmtDate(fromKey(goal.targetDate), { day: 'numeric', month: 'long', year: 'numeric' })}
              </p>
            </div>

            <Stepper label={t('Zeit pro Woche (höchstens)')} value={draft.hours} unit="h" min={2} max={25} onChange={(v) => set({ hours: v })} />
            <Stepper label={t('Bisher pro Woche (letzte 4 Wochen)')} value={draft.currentHours} unit="h" min={0} max={25} onChange={(v) => set({ currentHours: v })} />

            <fieldset>
              <legend className="text-subhead text-label-2">{t('Wann hast du Zeit?')}</legend>
              <div className="mt-1.5 divide-y divide-separator rounded-2xl bg-bg px-3">
                {WEEKDAYS_LONG.map((name, d) => (
                  <label key={d} className="flex min-h-11 items-center justify-between gap-3 text-body">
                    {name}
                    <select
                      value={draft.days[d]}
                      onChange={(e) => set({ days: draft.days.map((m, i) => (i === d ? Number(e.target.value) : m)) })}
                      className="h-9 rounded-lg bg-surface px-2 text-subhead outline-none focus:ring-2 focus:ring-label"
                    >
                      {DAY_OPTIONS.map((m) => (
                        <option key={m} value={m}>
                          {m ? t('bis {d}', { d: fmtDuration(m) }) : t('Ruhetag')}
                        </option>
                      ))}
                    </select>
                  </label>
                ))}
              </div>
              {noDays && <p className="mt-1 text-footnote text-label-2">{t('Wähl mindestens einen Tag.')}</p>}
            </fieldset>

            <fieldset className="space-y-3">
              <legend className="text-subhead text-label-2">{t('Dein aktueller Stand')}</legend>
              <Field icon={Bike} label={t('FTP')} hint={t('Watt, die du etwa 1 h halten kannst')}>
                <input
                  inputMode="numeric"
                  value={draft.ftp}
                  onChange={(e) => set({ ftp: e.target.value.replace(/\D/g, '').slice(0, 4) })}
                  placeholder="250"
                  aria-label={t('FTP in Watt')}
                  className="h-10 w-20 rounded-lg border border-separator bg-bg px-2 text-right text-body tabular-nums outline-none focus:border-label"
                />
                <span className="text-footnote text-label-2">W</span>
              </Field>
              <TimeField
                icon={Footprints}
                label={t('Laufzeit')}
                hint={t('aktuelle Bestzeit')}
                value={draft.runTime}
                onChange={(v) => set({ runTime: v })}
                defaultValue={draft.runDistance === '10k' ? '52:00' : '25:00'}
                minMinutes={draft.runDistance === '10k' ? 25 : 12}
                maxMinutes={draft.runDistance === '10k' ? 99 : 59}
                wheelLabel={t('Laufzeit über {d}', { d: draft.runDistance === '10k' ? '10 km' : '5 km' })}
              >
                <select
                  value={draft.runDistance}
                  onChange={(e) => {
                    const runDistance = e.target.value
                    // Zeit grob umrechnen (Riegel), damit sie zur neuen Strecke passt
                    const sec = parseTime(draft.runTime)
                    const conv = sec ? Math.round(sec * Math.pow(runDistance === '10k' ? 2 : 0.5, 1.06)) : null
                    const [lo, hi] = runDistance === '10k' ? [25, 99] : [12, 59]
                    const c = conv ? Math.min(hi * 60 + 59, Math.max(lo * 60, conv)) : null
                    set({ runDistance, runTime: c ? `${Math.floor(c / 60)}:${String(c % 60).padStart(2, '0')}` : draft.runTime })
                  }}
                  aria-label={t('Distanz')}
                  className="h-10 rounded-lg border border-separator bg-bg px-2 text-subhead outline-none focus:border-label"
                >
                  <option value="5k">5 km</option>
                  <option value="10k">10 km</option>
                </select>
              </TimeField>
              {isTri && (
                <TimeField
                  icon={Waves}
                  label={t('Schwimmen')}
                  hint={t('lockeres Dauertempo pro 100 m')}
                  value={draft.swimPace}
                  onChange={(v) => set({ swimPace: v })}
                  defaultValue="2:00"
                  minMinutes={1}
                  maxMinutes={4}
                  wheelLabel={t('Schwimmtempo pro 100 m')}
                />
              )}
            </fieldset>

            <label className="flex items-center justify-between gap-3">
              <span>
                <span className="block text-body">{t('Krafttraining')}</span>
                <span className="block text-footnote text-label-2">{t('1–2 × pro Woche, kurz')}</span>
              </span>
              <input type="checkbox" checked={draft.strength} onChange={(e) => set({ strength: e.target.checked })} className="size-5 accent-[var(--color-label)]" />
            </label>

            <div className="flex flex-wrap gap-2">
              <button
                onClick={apply}
                disabled={!valid}
                className="inline-flex h-11 items-center gap-2 rounded-full bg-label px-5 font-semibold text-on-label hover:opacity-85 disabled:opacity-40"
              >
                <Sparkles className="size-4" aria-hidden />
                {planState ? t('Plan neu berechnen') : t('Plan erstellen')}
              </button>
              {planState && (
                <button onClick={remove} className="inline-flex h-11 items-center gap-2 rounded-full px-4 font-semibold text-label-2 hover:bg-fill hover:text-label">
                  <Trash2 className="size-4" aria-hidden /> {t('Plan löschen')}
                </button>
              )}
            </div>
            <p className="text-footnote text-label-2">
              {planState
                ? stashCount
                  ? t('{n} eigene Einheiten sind ausgeblendet, solange der Plan läuft. Wenn du den Plan löschst, sind sie wieder im Kalender.', { n: stashCount })
                  : t('Neu berechnen räumt auch eigene Einheiten weg, die du inzwischen eingetragen hast. Beim Löschen kommen alle zurück.')
                : t('Deine eigenen Einheiten ab heute werden ausgeblendet und gespeichert. Wenn du den Plan löschst, sind sie wieder da.')}
            </p>
          </section>

          {/* Überblick */}
          {planState ? <Overview planState={planState} todayKey={todayKey} startKey={startKey} /> : <Explainer />}
        </div>
      )}
    </div>
  )
}

function Overview({ planState, todayKey, startKey }) {
  const { weeks, settings } = planState
  const z = zonesOf(settings)
  const maxMin = Math.max(...weeks.map((w) => w.minutes), 60)
  const left = weeks.filter((w) => w.weekKey >= startKey).length
  const tests = weeks.filter((w) => w.test && w.weekKey >= startKey)
  const current = weeks.find((w) => w.weekKey === startKey)
  // Phasen zusammenfassen für die Zeitleiste
  const phases = []
  for (const w of weeks) {
    const last = phases[phases.length - 1]
    if (last && last.phase === w.phase) last.n++
    else phases.push({ phase: w.phase, n: 1, from: w.weekKey })
  }

  return (
    <section aria-labelledby="plan-overview-title" className="space-y-5">
      <h2 id="plan-overview-title" className="sr-only">
        {t('Überblick')}
      </h2>
      <div className="rounded-3xl bg-surface p-5">
        <p className="text-subhead text-label-2">
          {t('Noch {n} Wochen bis zum Ziel', { n: left })}
          {current && ` · ${t('diese Woche: {phase}', { phase: PHASE_LABEL[current.phase] })}${current.recovery ? ` (${t('leichte Woche')})` : ''}`}
        </p>
        <h3 className="text-headline font-semibold">{t('Phasen und Umfang')}</h3>

        {/* Phasen */}
        <div className="mt-3 flex h-7 gap-0.5 overflow-hidden rounded-lg" aria-hidden>
          {phases.map((p, i) => (
            <div key={i} className={`${PHASE_TONE[p.phase]} flex min-w-0 items-center justify-center`} style={{ flexGrow: p.n }}>
              <span className={`truncate px-1 text-caption font-semibold ${p.phase === 'base' ? 'text-label' : 'text-white'}`}>{PHASE_LABEL[p.phase]}</span>
            </div>
          ))}
        </div>

        {/* Wochenumfang */}
        <div className="mt-3 flex h-28 items-end gap-0.5" aria-hidden>
          {weeks.map((w) => (
            <div
              key={w.weekKey}
              title={`${fmtDate(fromKey(w.weekKey))}: ${fmtDuration(w.minutes)}`}
              className={`relative flex-1 rounded-t ${w.weekKey < startKey ? 'bg-fill' : w.recovery ? 'bg-heat-1' : 'bg-heat-3'} ${w.weekKey === startKey ? 'outline-2 outline-offset-1 outline-label' : ''}`}
              style={{ height: `${Math.max(4, (w.minutes / maxMin) * 100)}%` }}
            >
              {w.test && <span className="absolute -top-2.5 left-1/2 size-1.5 -translate-x-1/2 rounded-full bg-label" />}
            </div>
          ))}
        </div>
        <p className="mt-2 text-footnote text-label-2">
          {t('Balken = Stunden pro Woche. Hell = leichte Woche, Punkt = Testwoche, umrandet = diese Woche.')}
        </p>
        <ul className="sr-only">
          {weeks.map((w) => (
            <li key={w.weekKey}>
              {fmtDate(fromKey(w.weekKey))}: {PHASE_LABEL[w.phase]}, {fmtDuration(w.minutes)}
              {w.recovery ? `, ${t('leichte Woche')}` : ''}
              {w.test ? `, ${t('Testwoche')}` : ''}
            </li>
          ))}
        </ul>
      </div>

      <div className="grid gap-5 sm:grid-cols-2">
        <div className="rounded-3xl bg-surface p-5">
          <h3 className="text-headline font-semibold">{t('Deine Zonen')}</h3>
          <dl className="mt-2 space-y-3 text-subhead">
            <ZoneGroup icon={Bike} title={t('Rad')} rows={[[t('Zone 2'), z.bike.z2], ['Sweet Spot', z.bike.sweetspot], [t('Schwelle'), z.bike.threshold], ['VO2max', z.bike.vo2]]} />
            <ZoneGroup icon={Footprints} title={t('Laufen')} rows={[[t('Locker'), z.run.easy], [t('Schwelle'), z.run.threshold], [t('Intervalle'), z.run.interval]]} />
            {settings.swimPace && <ZoneGroup icon={Waves} title={t('Schwimmen')} rows={[[t('Locker'), z.swim.easy], ['CSS', z.swim.css]]} />}
          </dl>
        </div>
        <div className="rounded-3xl bg-surface p-5">
          <h3 className="flex items-center gap-2 text-headline font-semibold">
            <FlaskConical className="size-5" aria-hidden /> {t('Tests')}
          </h3>
          <p className="text-footnote text-label-2">{t('Alle 6 Wochen ein FTP-Test und ein 5-km-Testlauf. Danach die neuen Werte links eintragen und den Plan neu berechnen.')}</p>
          {tests.length ? (
            <ul className="mt-2 divide-y divide-separator text-subhead">
              {tests.map((w) => (
                <li key={w.weekKey} className="py-2">
                  {t('Woche ab {date}', { date: fmtDate(fromKey(w.weekKey), { day: 'numeric', month: 'long' }) })}
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-2 text-subhead text-label-2">{t('Bis zum Ziel steht kein Test mehr an.')}</p>
          )}
        </div>
      </div>
      <p className="px-1 text-footnote text-label-2">
        {t('Erstellt am {date}. Ein Vorschlag nach gängigen Trainingsregeln, kein Ersatz für einen Trainer. Bei Krankheit, Schmerzen oder großer Müdigkeit lieber eine Einheit auslassen.', {
          date: fmtDate(fromKey(planState.createdAt), { day: 'numeric', month: 'long' }),
        })}
      </p>
    </section>
  )
}

function ZoneGroup({ icon: Icon, title, rows }) {
  return (
    <div>
      <dt className="flex items-center gap-1.5 text-footnote font-semibold text-label-2">
        <Icon className="size-3.5" aria-hidden /> {title}
      </dt>
      {rows.map(([label, value]) => (
        <dd key={label} className="flex justify-between gap-3 py-0.5">
          <span className="text-label-2">{label}</span>
          <span className="text-right tabular-nums">{value}</span>
        </dd>
      ))}
    </div>
  )
}

function Explainer() {
  const items = [
    [t('Phasen'), t('Grundlage, Aufbau, Spitze und Tapering bis zum Renntag. Jede 4. Woche ist leichter.')],
    [t('Intensität'), t('Etwa 80 % locker, 20 % hart: Zone 2, Sweet Spot, Schwelle und VO2max, harte Tage nie direkt hintereinander.')],
    [t('Deine Zeit'), t('Lange Einheiten kommen auf deine längsten Tage, nichts auf Ruhetage.')],
    [t('Tests'), t('Alle 6 Wochen FTP-Test und 5-km-Test, damit die Zonen stimmen.')],
  ]
  return (
    <div className="rounded-3xl bg-surface p-5">
      <h2 className="text-headline font-semibold">{t('So entsteht dein Plan')}</h2>
      <dl className="mt-2 space-y-3">
        {items.map(([title, text]) => (
          <div key={title}>
            <dt className="text-subhead font-semibold">{title}</dt>
            <dd className="text-subhead text-label-2">{text}</dd>
          </div>
        ))}
      </dl>
    </div>
  )
}

function Stepper({ label, value, unit, min, max, onChange }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="text-subhead text-label-2">{label}</span>
      <span className="flex items-center gap-2">
        <button type="button" aria-label={t('{label}: weniger', { label })} onClick={() => onChange(Math.max(min, value - 1))} className="grid size-9 place-items-center rounded-full bg-fill hover:opacity-80">
          <Minus className="size-4" />
        </button>
        <span className="min-w-12 text-center text-headline font-bold tabular-nums" aria-live="polite">
          {value} {unit}
        </span>
        <button type="button" aria-label={t('{label}: mehr', { label })} onClick={() => onChange(Math.min(max, value + 1))} className="grid size-9 place-items-center rounded-full bg-fill hover:opacity-80">
          <Plus className="size-4" />
        </button>
      </span>
    </div>
  )
}

function Field({ icon: Icon, label, hint, error, children }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="min-w-0">
        <span className="flex items-center gap-1.5 text-body">
          <Icon className="size-4 text-label-2" aria-hidden /> {label}
        </span>
        <span className={`block text-footnote ${error ? 'font-semibold text-label' : 'text-label-2'}`}>{hint}</span>
      </span>
      <span className="flex shrink-0 items-center gap-1.5">{children}</span>
    </div>
  )
}


/** Zeit mit Drehrad. Leer = noch nicht angegeben; dann erst „Zeit eintragen“. */
function TimeField({ icon: Icon, label, hint, value, onChange, defaultValue, minMinutes, maxMinutes, wheelLabel, children }) {
  const set = Boolean(parseTime(value))
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-3">
        <span className="min-w-0">
          <span className="flex items-center gap-1.5 text-body">
            <Icon className="size-4 text-label-2" aria-hidden /> {label}
          </span>
          <span className="block text-footnote text-label-2">{hint}</span>
        </span>
        <span className="flex shrink-0 items-center gap-1.5">
          {children}
          {set ? (
            <button type="button" onClick={() => onChange('')} aria-label={t('{name} entfernen', { name: label })} className="grid size-9 place-items-center rounded-full text-label-2 hover:bg-fill hover:text-label">
              <X className="size-4" />
            </button>
          ) : (
            <button type="button" onClick={() => onChange(defaultValue)} className="h-10 rounded-lg bg-fill px-3 text-subhead font-semibold hover:opacity-80">
              {t('Zeit eintragen')}
            </button>
          )}
        </span>
      </div>
      {set && <TimeWheel value={value} onChange={onChange} minMinutes={minMinutes} maxMinutes={maxMinutes} label={wheelLabel} />}
    </div>
  )
}
