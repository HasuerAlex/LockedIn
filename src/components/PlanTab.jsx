import { useEffect, useState } from 'react'
import { CalendarClock, CalendarRange, Waves, Bike, Footprints, Undo2, X } from 'lucide-react'
import { fmtDate, fromKey, mondayOf, toKey } from '../lib/utils'
import { useCountUp } from '../lib/motion'
import { anchorOf, fmtPace, parseTime, PHASE_LABEL, planWeeks, zoneTable } from '../lib/trainingPlan'
import { addDaysKey } from '../lib/week'
import TimeWheel from './TimeWheel'
import Toggle from './Toggle'
import { raceLabel, raceOf } from '../lib/races'
import { t } from '../lib/i18n'

/**
 * Tab „Saison“: Überblick bis zum Ziel (Phasen, Steigerung, leichte Wochen, Tests) und Trainingszonen.
 * Es werden keine Einheiten in den Kalender eingetragen. Gespeichert wird nur der Stand unter trainingPlan.settings.
 */
export default function PlanTab({ goal, today, plans, setPlans, recurringState, setRecurringState, planState, setPlanState, onDeleted, goToTraining }) {
  const settings = { runDistance: '5k', ftp: '', runTime: '', swimPace: '', ...planState?.settings }
  // Beim Ändern eines Werts das Datum merken (für „Stand vom …“ bei den Tests)
  const set = (patch) => {
    const stamp = {}
    if ('ftp' in patch) stamp.ftpDate = toKey(today)
    if ('runTime' in patch) stamp.runDate = toKey(today)
    if ('swimPace' in patch) stamp.swimDate = toKey(today)
    setPlanState({ ...(planState ?? {}), settings: { ...settings, ...patch, ...stamp } })
  }
  const [dialog, setDialog] = useState(false) // Fenster „Ergebnis eintragen“
  const race = raceOf(goal)
  const isTri = race.type === 'triathlon'
  const todayKey = toKey(today)
  const startKey = toKey(mondayOf(today))
  const goalOk = goal?.targetDate && goal.targetDate > todayKey
  const allWeeks = goalOk ? planWeeks({ ...goal, race }, anchorOf(goal, startKey)) : []
  const weeks = allWeeks.filter((w) => w.weekKey >= startKey)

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
        <>
          {/* Ziel-Leiste */}
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 rounded-2xl bg-surface px-5 py-3.5 text-subhead">
            <p className="min-w-0">
              <span className="font-semibold">{goal.title || raceLabel(race)}</span>
              <span className="ml-3 text-label-2">{fmtDate(fromKey(goal.targetDate), { day: 'numeric', month: 'long', year: 'numeric' })}</span>
            </p>
            <p className="text-footnote text-label-2 tabular-nums">{t('{n} Wochen bis zum Ziel', { n: weeks.length })}</p>
          </div>


          <Overview
            onEnter={() => setDialog(true)}
            weeks={weeks}
            allWeeks={allWeeks}
            settings={settings}
            startKey={startKey}
            isTri={isTri}
            auto={planState?.autoTests !== false}
            setAuto={(on) => setPlanState({ ...(planState ?? {}), settings, autoTests: on })}
          />
          {dialog && (
            <ResultDialog
              settings={settings}
              isTri={isTri}
              onClose={() => setDialog(false)}
              onSave={(patch) => {
                set(patch)
                setDialog(false)
              }}
            />
          )}
        </>
      )}
    </div>
  )
}

function Overview({ onEnter, weeks, allWeeks, settings, startKey, isTri, auto, setAuto }) {
  const z = zoneTable(settings)
  const tests = weeks.filter((w) => w.test)
  const weekNo = new Map(allWeeks.map((w, i) => [w.weekKey, i + 1]))
  const phases = []
  for (const w of allWeeks) {
    const last = phases[phases.length - 1]
    if (last && last.phase === w.phase) {
      last.n++
      last.to = w.weekKey
    } else phases.push({ phase: w.phase, n: 1, from: w.weekKey, to: w.weekKey })
  }
  const short = (key) => fmtDate(fromKey(key), { day: 'numeric', month: 'short' })
  const stamp = (key) => (key ? fmtDate(fromKey(key), { day: 'numeric', month: 'short' }) : t('noch offen'))
  const runLabel = settings.runDistance === '10k' ? '10 km' : '5 km'

  return (
    <>
      <Card title={t('Saisonphasen')} note={allWeeks.length === 1 ? t('1 Woche') : t('{n} Wochen', { n: allWeeks.length })}>
        <ul className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {phases.map((p) => (
            <li key={p.from} className={`rounded-2xl border p-4 ${weeks[0] && p.from <= startKey && startKey <= p.to ? 'border-label' : 'border-separator'}`}>
              <p className="text-footnote font-medium text-label-2">{PHASE_LABEL[p.phase]}</p>
              <p className="mt-1 text-title-2 font-semibold tabular-nums">
                {p.n} <span className="text-footnote font-medium text-label-2">{p.n === 1 ? t('Woche') : t('Wochen')}</span>
              </p>
              <p className="mt-1 text-caption text-label-2 tabular-nums">
                {short(p.from)} – {short(addDaysKey(p.to, 6))}
              </p>
            </li>
          ))}
        </ul>
      </Card>

      <Card title={t('Belastung pro Woche')} note={t('Jede vierte Woche ist leichter')}>
        {/* Hauptdiagramm: neutrale Wochen, die aktuelle Woche im Akzent; ruhiges Raster mit 50/100 % und Monatsnamen */}
        <div className="relative mt-2 h-44" aria-hidden>
          {[100, 50].map((v) => (
            <div key={v} className="absolute inset-x-0 border-t border-dashed border-separator" style={{ bottom: `${v}%` }}>
              <span className="absolute -top-2.5 right-0 bg-surface pl-1.5 text-caption text-label-2 tabular-nums">{v} %</span>
            </div>
          ))}
          <div className="absolute inset-0 right-10 flex items-end gap-0.5">
            {weeks.map((w) => {
              const now = w.weekKey === startKey
              return (
                <div
                  key={w.weekKey}
                  title={`${fmtDate(fromKey(w.weekKey))}: ${w.load} %`}
                  className={`relative flex-1 rounded-t-sm ${now ? 'bg-accent' : w.recovery ? 'bg-heat-1' : w.raceWeek ? 'bg-label' : 'bg-heat-2'}`}
                  style={{ height: `${Math.max(4, w.load)}%` }}
                >
                  {w.test && <span className="absolute -top-2.5 left-1/2 size-1.5 -translate-x-1/2 rounded-full bg-label-2" />}
                </div>
              )
            })}
          </div>
        </div>
        <div className="mt-2 flex gap-0.5 pr-10" aria-hidden>
          {weeks.map((w, i) => {
            const d = fromKey(w.weekKey)
            const first = i === 0 || fromKey(weeks[i - 1].weekKey).getMonth() !== d.getMonth()
            return (
              <span key={w.weekKey} className="relative flex-1 text-caption text-label-2">
                {first && <span className="absolute left-0 whitespace-nowrap">{fmtDate(d, { month: 'short' })}</span>}
              </span>
            )
          })}
        </div>
        <p className="mt-6 flex flex-wrap gap-x-4 gap-y-1 text-footnote text-label-2">
          <span className="inline-flex items-center gap-1.5"><span className="size-2 rounded-sm bg-accent" aria-hidden />{t('Diese Woche')}</span>
          <span className="inline-flex items-center gap-1.5"><span className="size-2 rounded-sm bg-heat-1" aria-hidden />{t('Leichte Woche')}</span>
          <span className="inline-flex items-center gap-1.5"><span className="size-1.5 rounded-full bg-label-2" aria-hidden />{t('Testwoche')}</span>
          <span className="inline-flex items-center gap-1.5"><span className="size-2 rounded-sm bg-label" aria-hidden />{t('Rennwoche')}</span>
        </p>
        <ul className="sr-only">
          {weeks.map((w) => (
            <li key={w.weekKey}>
              {fmtDate(fromKey(w.weekKey))}: {PHASE_LABEL[w.phase]}, {w.load} %{w.recovery ? `, ${t('leichte Woche')}` : ''}
              {w.test ? `, ${t('Testwoche')}` : ''}
            </li>
          ))}
        </ul>
      </Card>

      <Card title={t('Tests alle 6 Wochen')} note={t('FTP-Test und 5-km-Test werden automatisch eingetragen')}>
        <ul className="flex flex-wrap gap-3">
          <TestTile label="FTP" num={Number(settings.ftp) || null} format={(v) => `${Math.round(v)} W`} date={stamp(settings.ftp && settings.ftpDate)} />
          <TestTile label={runLabel} num={parseTime(settings.runTime)} format={fmtPace} date={stamp(parseTime(settings.runTime) && settings.runDate)} />
          {isTri && <TestTile label={t('100 m')} num={parseTime(settings.swimPace)} format={fmtPace} date={stamp(parseTime(settings.swimPace) && settings.swimDate)} />}
          <li className="flex items-center">
            <button onClick={onEnter} className="h-11 rounded-full bg-label px-4 text-subhead font-semibold text-on-label hover:opacity-85">
              {t('Ergebnis eintragen')}
            </button>
          </li>
        </ul>
        <div className="mt-4 flex items-center justify-between gap-3 text-subhead">
          <span aria-hidden>{t('Tests automatisch in den Kalender eintragen')}</span>
          <Toggle label={t('Tests automatisch in den Kalender eintragen')} checked={auto} onChange={setAuto} />
        </div>
        {tests.length ? (
          <ul className="mt-2 divide-y divide-separator">
            {tests.map((w) => (
              <li key={w.weekKey} className="flex items-center gap-3 py-3">
                <CalendarClock className="size-4 shrink-0 text-label-2" aria-hidden />
                <span className="min-w-0 flex-1 truncate text-subhead font-semibold tabular-nums" aria-label={t('Woche ab {date}', { date: fmtDate(fromKey(w.weekKey), { day: 'numeric', month: 'long' }) })}>
                  {fmtDate(fromKey(w.weekKey), { day: 'numeric', month: 'short' })}
                </span>
                <span className="shrink-0 text-footnote text-label-2">{t('Woche {n}', { n: weekNo.get(w.weekKey) })}</span>
                <button onClick={onEnter} className="h-9 shrink-0 rounded-full border border-separator px-3.5 text-footnote font-semibold hover:bg-fill">
                  {t('Ergebnis eintragen')}
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-3 text-subhead text-label-2">{t('Bis zum Ziel steht kein Test mehr an')}</p>
        )}
      </Card>

      <Card title={t('Trainingszonen')} note={t('Berechnet aus deinen letzten Tests')}>
        <div className={`grid gap-6 ${isTri ? 'lg:grid-cols-3' : 'md:grid-cols-2'}`}>
          <ZoneTable title={t('Rad — Leistung')} rows={z.bike} hint={z.hasBike ? null : t('Mit deiner FTP siehst du hier Watt statt % FTP.')} />
          <ZoneTable title={t('Laufen — Tempo')} rows={z.run} hint={z.hasRun ? null : t('Trag deine Laufzeit ein, dann stehen hier die Tempos.')} />
          {isTri && <ZoneTable title={t('Schwimmen — Tempo')} rows={z.swim} hint={z.hasSwim ? null : t('Trag dein Schwimmtempo ein, dann stehen hier die Tempos.')} />}
        </div>
      </Card>

    </>
  )
}

/** Fenster „Ergebnis eintragen“: neue Testwerte; gespeichert werden nur geänderte Werte (mit heutigem Datum) */
function ResultDialog({ settings, isTri, onClose, onSave }) {
  const [draft, setDraft] = useState(settings)
  const upd = (patch) => setDraft((d) => ({ ...d, ...patch }))
  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose()
    document.addEventListener('keydown', onKey)
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = prev
    }
  }, [onClose])
  const keys = ['ftp', 'runTime', 'runDistance', 'swimPace']
  const patch = Object.fromEntries(keys.filter((k) => (draft[k] ?? '') !== (settings[k] ?? '')).map((k) => [k, draft[k]]))
  const changed = Object.keys(patch).length > 0

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 sm:items-center sm:p-4" onClick={onClose}>
      <form
        role="dialog"
        aria-modal="true"
        aria-labelledby="result-title"
        onSubmit={(e) => {
          e.preventDefault()
          if (changed) onSave(patch)
          else onClose()
        }}
        onClick={(e) => e.stopPropagation()}
        className="max-h-[92dvh] w-full max-w-lg overflow-y-auto rounded-t-3xl bg-surface pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-2xl sm:rounded-3xl"
      >
        <div className="sticky top-0 z-10 grid grid-cols-[1fr_auto_1fr] items-center border-b border-separator bg-surface px-2 py-1">
          <button type="button" onClick={onClose} className="h-11 justify-self-start rounded-full px-3 text-body hover:bg-fill">
            {t('Abbrechen')}
          </button>
          <h2 id="result-title" className="text-headline font-semibold whitespace-nowrap">
            {t('Testergebnis')}
          </h2>
          <button type="submit" className="h-11 justify-self-end rounded-full px-3 text-body font-semibold hover:bg-fill">
            {t('Speichern')}
          </button>
        </div>
        <div className="space-y-6 px-5 pt-5">
          <p className="text-subhead text-label-2">{t('Trag deine neuen Werte aus dem Test ein. Die Zonen rechnen sich danach neu.')}</p>
        <div className="space-y-6">
          <Field icon={Bike} label={t('FTP')} hint={t('Watt, die du etwa 1 h halten kannst')}>
            <input
                                inputMode="numeric"
              value={draft.ftp}
              onChange={(e) => upd({ ftp: e.target.value.replace(/\D/g, '').slice(0, 4) })}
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
            onChange={(v) => upd({ runTime: v })}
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
                upd({ runDistance, runTime: c ? `${Math.floor(c / 60)}:${String(c % 60).padStart(2, '0')}` : draft.runTime })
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
              onChange={(v) => upd({ swimPace: v })}
              defaultValue="2:00"
              minMinutes={1}
              maxMinutes={4}
              wheelLabel={t('Schwimmtempo pro 100 m')}
            />
          )}
        </div>
        </div>
      </form>
    </div>
  )
}

/** Karte mit Überschrift (Großbuchstaben) und Hinweis rechts */
function Card({ id, title, note, children }) {
  const headingId = `${id ?? title.replace(/\W+/g, '-').toLowerCase()}-title`
  return (
    <section id={id} aria-labelledby={headingId} className="scroll-mt-6 rounded-3xl bg-surface p-5 sm:p-6">
      <div className="mb-4 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 id={headingId} className="text-headline font-semibold tracking-tight">
          {title}
        </h2>
        {note && <p className="text-footnote text-label-2">{note}</p>}
      </div>
      {children}
    </section>
  )
}

/** Testwert-Kachel: ein neuer Wert zählt von altem Wert hoch (bzw. runter) */
function TestTile({ label, num, format, date }) {
  const shown = useCountUp(num)
  return (
    <li className="min-w-24 rounded-2xl border border-separator px-4 py-3">
      <p className="text-footnote font-medium text-label-2">{label}</p>
      <p className="mt-0.5 text-title-3 font-semibold tabular-nums">{num ? format(Math.round(shown)) : '–'}</p>
      <p className="text-caption text-label-2">{date}</p>
    </li>
  )
}

function ZoneTable({ title, rows, hint }) {
  return (
    <div>
      <h3 className="mb-2 text-footnote font-medium text-label-2">{title}</h3>
      <dl>
        {rows.map(([zone, name, value], i) => (
          <div key={zone} className={`flex items-center gap-3 rounded-xl px-3 py-2 text-subhead ${i % 2 === 0 ? 'bg-fill/70' : ''}`}>
            <dt className="flex min-w-0 flex-1 items-center gap-3">
              <span className="w-6 text-caption text-label-2">{zone}</span>
              <span className="truncate">{name}</span>
            </dt>
            <dd className="text-right text-footnote tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
      {hint && <p className="mt-2 text-footnote text-label-2">{hint}</p>}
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
