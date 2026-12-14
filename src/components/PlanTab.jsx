import { CalendarRange, Waves, Bike, Footprints, FlaskConical, Undo2, X } from 'lucide-react'
import { fmtDate, fromKey, mondayOf, toKey } from '../lib/utils'
import { anchorOf, parseTime, PHASE_LABEL, planWeeks, zonesOf } from '../lib/trainingPlan'
import TimeWheel from './TimeWheel'
import { raceLabel, raceOf } from '../lib/races'
import { t } from '../lib/i18n'

const PHASE_TONE = { base: 'bg-heat-1', build: 'bg-heat-2', peak: 'bg-heat-3', taper: 'bg-heat-4' }

/**
 * Tab „Saison“: Überblick bis zum Ziel (Phasen, Steigerung, leichte Wochen, Tests) und Trainingszonen.
 * Es werden keine Einheiten in den Kalender eingetragen. Gespeichert wird nur der Stand unter trainingPlan.settings.
 */
export default function PlanTab({ goal, today, plans, setPlans, recurringState, setRecurringState, planState, setPlanState, onDeleted, goToTraining }) {
  const settings = { runDistance: '5k', ftp: '', runTime: '', swimPace: '', ...planState?.settings }
  const set = (patch) => setPlanState({ ...(planState ?? {}), settings: { ...settings, ...patch } })
  const race = raceOf(goal)
  const isTri = race.type === 'triathlon'
  const todayKey = toKey(today)
  const startKey = toKey(mondayOf(today))
  const goalOk = goal?.targetDate && goal.targetDate > todayKey

  // Aus der früheren Version: Plan-Einheiten im Kalender und ausgeblendete eigene Einheiten
  const leftovers = Object.entries(plans).some(([k, l]) => k >= startKey && l.some((x) => x.plan && !x.done)) || Boolean(planState?.stash)
  const cleanUp = () => {
    const before = { plans, recurringState, planState }
    const stash = planState?.stash ?? { sessions: {}, skipped: {} }
    const firstDay = (today.getDay() + 6) % 7
    const next = {}
    for (const [k, list] of Object.entries(plans)) {
      next[k] = k < startKey ? list : list.filter((x) => !(x.plan && !x.done && (k > startKey || x.day >= firstDay)))
    }
    for (const [k, list] of Object.entries(stash.sessions ?? {})) {
      const ids = new Set((next[k] ?? []).map((x) => x.id))
      next[k] = [...(next[k] ?? []), ...list.filter((x) => !ids.has(x.id))]
    }
    const rec = { ...recurringState }
    for (const [w, ids] of Object.entries(stash.skipped ?? {})) {
      const state = { ...(rec[w] ?? {}) }
      ids.forEach((id) => state[id] === 'skipped' && delete state[id])
      rec[w] = state
    }
    setPlans(next)
    setRecurringState(rec)
    setPlanState({ settings, tests: planState?.tests, autoTests: planState?.autoTests })
    onDeleted(t('Alter Plan entfernt, deine eigenen Einheiten sind zurück'), () => {
      setPlans(before.plans)
      setRecurringState(before.recurringState)
      setPlanState(before.planState)
    })
  }

  return (
    <div className="space-y-6">
      <div className="px-1">
        <h1 className="text-title-2 font-bold">{t('Saison')}</h1>
        <p className="text-subhead text-label-2">{t('Dein Weg bis zum Ziel: Phasen, Steigerung, leichte Wochen, Tests und deine Trainingszonen.')}</p>
      </div>

      {leftovers && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-3xl bg-surface p-5">
          <p className="min-w-0 flex-1 text-subhead">
            {t('Im Kalender stehen noch Einheiten aus dem früheren automatischen Plan. Entfernen holt auch deine ausgeblendeten eigenen Einheiten zurück.')}
          </p>
          <button onClick={cleanUp} className="inline-flex h-11 items-center gap-2 rounded-full bg-label px-4 font-semibold text-on-label hover:opacity-85">
            <Undo2 className="size-4" aria-hidden /> {t('Alten Plan entfernen')}
          </button>
        </div>
      )}

      {!goalOk ? (
        <div className="rounded-3xl bg-surface p-6 text-center">
          <CalendarRange className="mx-auto size-8 text-label-2" aria-hidden />
          <p className="mt-2 text-headline font-semibold">{t('Zuerst ein Ziel festlegen')}</p>
          <p className="text-subhead text-label-2">{t('Die Übersicht rechnet bis zu deinem Wettkampf. Leg im Training ein Ziel mit Datum in der Zukunft fest.')}</p>
          <button onClick={goToTraining} className="mt-3 inline-flex h-11 items-center gap-2 rounded-full bg-label px-4 font-semibold text-on-label hover:opacity-85">
            <CalendarRange className="size-4" aria-hidden /> {t('Zum Training')}
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-6 lg:grid-cols-[400px_minmax(0,1fr)]">
          {/* Stand */}
          <section aria-labelledby="plan-settings-title" className="space-y-5 rounded-3xl bg-surface p-5">
            <div>
              <h2 id="plan-settings-title" className="text-headline font-semibold">
                {t('Dein aktueller Stand')}
              </h2>
              <p className="text-subhead text-label-2">
                {raceLabel(race)} · {fmtDate(fromKey(goal.targetDate), { day: 'numeric', month: 'long', year: 'numeric' })}
              </p>
            </div>
            <Field icon={Bike} label={t('FTP')} hint={t('Watt, die du etwa 1 h halten kannst')}>
              <input
                inputMode="numeric"
                value={settings.ftp}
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
              value={settings.runTime}
              onChange={(v) => set({ runTime: v })}
              defaultValue={settings.runDistance === '10k' ? '52:00' : '25:00'}
              minMinutes={settings.runDistance === '10k' ? 25 : 12}
              maxMinutes={settings.runDistance === '10k' ? 99 : 59}
              wheelLabel={t('Laufzeit über {d}', { d: settings.runDistance === '10k' ? '10 km' : '5 km' })}
            >
              <select
                value={settings.runDistance}
                onChange={(e) => {
                  const runDistance = e.target.value
                  // Zeit grob umrechnen (Riegel), damit sie zur neuen Strecke passt
                  const sec = parseTime(settings.runTime)
                  const conv = sec ? Math.round(sec * Math.pow(runDistance === '10k' ? 2 : 0.5, 1.06)) : null
                  const [lo, hi] = runDistance === '10k' ? [25, 99] : [12, 59]
                  const c = conv ? Math.min(hi * 60 + 59, Math.max(lo * 60, conv)) : null
                  set({ runDistance, runTime: c ? `${Math.floor(c / 60)}:${String(c % 60).padStart(2, '0')}` : settings.runTime })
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
                value={settings.swimPace}
                onChange={(v) => set({ swimPace: v })}
                defaultValue="2:00"
                minMinutes={1}
                maxMinutes={4}
                wheelLabel={t('Schwimmtempo pro 100 m')}
              />
            )}
            <p className="text-footnote text-label-2">{t('Wird automatisch gespeichert. Nach jedem Test die neuen Werte hier eintragen.')}</p>
          </section>

          <Overview weeks={planWeeks({ ...goal, race }, anchorOf(goal, startKey)).filter((w) => w.weekKey >= startKey)} settings={settings} startKey={startKey} isTri={isTri} auto={planState?.autoTests !== false} setAuto={(on) => setPlanState({ ...(planState ?? {}), settings, autoTests: on })} />
        </div>
      )}
    </div>
  )
}

function Overview({ weeks, settings, startKey, isTri, auto, setAuto }) {
  const z = zonesOf(settings)
  const tests = weeks.filter((w) => w.test)
  const current = weeks[0]
  const phases = []
  for (const w of weeks) {
    const last = phases[phases.length - 1]
    if (last && last.phase === w.phase) last.n++
    else phases.push({ phase: w.phase, n: 1 })
  }

  return (
    <section aria-labelledby="plan-overview-title" className="space-y-5">
      <h2 id="plan-overview-title" className="sr-only">
        {t('Überblick')}
      </h2>
      <div className="rounded-3xl bg-surface p-5">
        <p className="text-subhead text-label-2">
          {t('Noch {n} Wochen bis zum Ziel', { n: weeks.length })}
          {current && ` · ${t('diese Woche: {phase}', { phase: PHASE_LABEL[current.phase] })}${current.recovery ? ` (${t('leichte Woche')})` : ''}`}
        </p>
        <h3 className="text-headline font-semibold">{t('Phasen und Belastung')}</h3>

        <div className="mt-3 flex h-7 gap-0.5 overflow-hidden rounded-lg" aria-hidden>
          {phases.map((p, i) => (
            <div key={i} className={`${PHASE_TONE[p.phase]} flex min-w-0 items-center justify-center`} style={{ flexGrow: p.n }}>
              <span className={`truncate px-1 text-caption font-semibold ${p.phase === 'base' ? 'text-label' : 'text-white'}`}>{PHASE_LABEL[p.phase]}</span>
            </div>
          ))}
        </div>

        <div className="mt-3 flex h-28 items-end gap-0.5" aria-hidden>
          {weeks.map((w) => (
            <div
              key={w.weekKey}
              title={`${fmtDate(fromKey(w.weekKey))}: ${w.load} %`}
              className={`relative flex-1 rounded-t ${w.recovery ? 'bg-heat-1' : w.raceWeek ? 'bg-label' : 'bg-heat-3'} ${w.weekKey === startKey ? 'outline-2 outline-offset-1 outline-label' : ''}`}
              style={{ height: `${Math.max(4, w.load)}%` }}
            >
              {w.test && <span className="absolute -top-2.5 left-1/2 size-1.5 -translate-x-1/2 rounded-full bg-label" />}
            </div>
          ))}
        </div>
        <p className="mt-2 text-footnote text-label-2">
          {t('Balken = Belastung der Woche im Vergleich zur stärksten. Hell = leichte Woche, Punkt = Testwoche, umrandet = diese Woche, letzter Balken = Rennwoche.')}
        </p>
        <ul className="sr-only">
          {weeks.map((w) => (
            <li key={w.weekKey}>
              {fmtDate(fromKey(w.weekKey))}: {PHASE_LABEL[w.phase]}, {w.load} %{w.recovery ? `, ${t('leichte Woche')}` : ''}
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
            {isTri && <ZoneGroup icon={Waves} title={t('Schwimmen')} rows={[[t('Locker'), z.swim.easy], ['CSS', z.swim.css]]} />}
          </dl>
        </div>
        <div className="rounded-3xl bg-surface p-5">
          <h3 className="flex items-center gap-2 text-headline font-semibold">
            <FlaskConical className="size-5" aria-hidden /> {t('Tests')}
          </h3>
          <p className="text-footnote text-label-2">
            {t('Alle 6 Wochen ein FTP-Test und ein 5-km-Testlauf. Sie ersetzen deine letzte kürzere Rad- und lockere Laufeinheit der Woche (ohne passende Einheit: Samstag bzw. Sonntag).')}
          </p>
          <label className="mt-3 flex items-center justify-between gap-3 text-subhead">
            <span>{t('Tests automatisch in den Kalender eintragen')}</span>
            <input type="checkbox" role="switch" checked={auto} onChange={(e) => setAuto(e.target.checked)} className="size-5 accent-label" />
          </label>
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
      <p className="px-1 text-footnote text-label-2">{t('Ein Überblick nach gängigen Trainingsregeln, kein Ersatz für einen Trainer.')}</p>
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
