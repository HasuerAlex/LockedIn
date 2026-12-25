import { useEffect, useState } from 'react'
import { ChevronLeft, ChevronRight, Plus, Trash2, Star, UserRound, Clock, Droplets, Zap, Utensils, Search, History } from 'lucide-react'
import Toggle from './Toggle'
import { loadFoodDb, portion, searchFoods } from '../lib/foodDb'
import { SPORTS, addDays, fmtDate, fmtDuration, toKey, uid } from '../lib/utils'
import {
  MEALS,
  dailyTargets,
  fuelPlan,
  kcalFromMacros,
  mealForNow,
  profileComplete,
  shiftTime,
  sessionKcal,
  totals,
} from '../lib/nutrition'
import { locale, t } from '../lib/i18n'

const fmt = (v) => Math.round(v).toLocaleString(locale())

export default function FoodTracker({ today, profile, food, setFood, favorites, setFavorites, sessionsFor, onDeleted, openSettings }) {
  const [day, setDay] = useState(today)
  const [sheetMeal, setSheetMeal] = useState(null) // null = Sheet zu
  const dateKey = toKey(day)
  const isToday = dateKey === toKey(today)
  const entries = food[dateKey] ?? []
  const sessions = sessionsFor(day)
  const ready = profileComplete(profile)
  const target = ready ? dailyTargets(profile, sessions) : null
  const eaten = totals(entries)

  // Zuletzt gegessen: die letzten 8 verschiedenen Einträge aus den letzten Tagen
  const recent = []
  for (const key of Object.keys(food).sort().reverse()) {
    for (const e of [...food[key]].reverse()) {
      if (recent.length >= 8) break
      if (!recent.some((r) => r.name === e.name)) recent.push(e)
    }
    if (recent.length >= 8) break
  }

  const addEntry = (entry) => setFood((all) => ({ ...all, [dateKey]: [...(all[dateKey] ?? []), { ...entry, id: uid() }] }))
  const removeEntry = (entry) => {
    const index = entries.findIndex((e) => e.id === entry.id)
    setFood((all) => {
      const list = (all[dateKey] ?? []).filter((e) => e.id !== entry.id)
      const next = { ...all }
      if (list.length) next[dateKey] = list
      else delete next[dateKey]
      return next
    })
    onDeleted(t('„{name}“ gelöscht', { name: entry.name }), () =>
      setFood((all) => {
        const list = [...(all[dateKey] ?? [])]
        list.splice(index, 0, entry)
        return { ...all, [dateKey]: list }
      }),
    )
  }

  const dayLabel = isToday
    ? t('Heute')
    : dateKey === toKey(addDays(today, -1))
      ? t('Gestern')
      : dateKey === toKey(addDays(today, 1))
        ? t('Morgen')
        : day.toLocaleDateString(locale(), { weekday: 'long' })

  return (
    <div className="space-y-8">
      {/* Tag wählen */}
      <nav aria-label={t('Tag wählen')} className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1">
          <button onClick={() => setDay(addDays(day, -1))} aria-label={t('Vorheriger Tag')} className="grid size-11 place-items-center rounded-full bg-surface hover:bg-fill">
            <ChevronLeft className="size-5" />
          </button>
          <button onClick={() => setDay(addDays(day, 1))} aria-label={t('Nächster Tag')} className="grid size-11 place-items-center rounded-full bg-surface hover:bg-fill">
            <ChevronRight className="size-5" />
          </button>
          <p className="ml-2" aria-live="polite">
            <span className="block text-headline font-semibold">{dayLabel}</span>
            <span className="block text-footnote text-label-2">{fmtDate(day, { day: '2-digit', month: '2-digit', year: 'numeric' })}</span>
          </p>
        </div>
        {!isToday && (
          <button onClick={() => setDay(today)} className="h-11 rounded-full bg-surface px-4 text-subhead font-semibold hover:bg-fill">
            {t('Heute')}
          </button>
        )}
      </nav>

      {!ready && (
        <div className="flex flex-wrap items-center gap-4 rounded-3xl bg-surface p-5">
          <span className="grid size-11 place-items-center rounded-xl bg-fill" aria-hidden>
            <UserRound className="size-6" />
          </span>
          <div className="min-w-0 flex-1 basis-56">
            <p className="text-headline font-semibold">{t('Profil ausfüllen')}</p>
            <p className="text-subhead text-label-2">{t('Mit Gewicht, Größe und Alter berechnet LockedIn dein Tagesziel und die Verpflegung fürs Training.')}</p>
          </div>
          <button onClick={openSettings} className="h-11 w-full rounded-full bg-label px-5 text-headline font-semibold text-on-label hover:opacity-85 sm:w-auto">
            {t('Zum Profil')}
          </button>
        </div>
      )}

      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-8 lg:grid-cols-[minmax(0,1fr)_400px]">
        <div className="space-y-8">
          <Targets target={target} eaten={eaten} />
          <Meals entries={entries} onAdd={(meal) => setSheetMeal(meal)} onRemove={removeEntry} />
        </div>
        <FuelPlanner sessions={sessions} profile={ready ? profile : null} target={target} />
      </div>

      {sheetMeal && (
        <FoodSheet
          defaultMeal={sheetMeal}
          favorites={favorites}
          setFavorites={setFavorites}
          recent={recent}
          onClose={() => setSheetMeal(null)}
          onAdd={(e) => {
            addEntry(e)
            setSheetMeal(null)
          }}
        />
      )}
    </div>
  )
}

/* ---------- Tagesziel ---------- */

function Bar({ label, value, goal, unit }) {
  const p = goal ? Math.min(100, (value / goal) * 100) : 0
  const over = goal && value > goal * 1.05
  return (
    <div>
      <div className="flex items-baseline justify-between gap-2 text-subhead">
        <span className="font-semibold">{label}</span>
        <span className="tabular-nums text-label-2">
          <span className="font-semibold text-label">{fmt(value)}</span>
          {goal ? ` / ${fmt(goal)} ${unit}` : ` ${unit}`}
        </span>
      </div>
      <div
        role="progressbar"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={goal || 0}
        aria-valuenow={Math.round(value)}
        className="mt-1 h-2 overflow-hidden rounded-full bg-fill"
      >
        <div className={`h-full rounded-full transition-[width] duration-500 ${over ? 'bg-label-2' : 'bg-label'}`} style={{ width: `${goal ? p : 0}%` }} />
      </div>
    </div>
  )
}

function Targets({ target, eaten }) {
  const left = target ? target.kcal - eaten.kcal : 0
  return (
    <section data-spotlight aria-labelledby="targets-title" className="rounded-3xl bg-surface p-5">
      <h2 id="targets-title" className="text-subhead text-label-2">
        {t('Kalorien')}
      </h2>
      <p className="mt-0.5 text-title-2 font-bold tabular-nums">
        {fmt(eaten.kcal)} {target && <span className="font-semibold text-label-2">{t('von {n} kcal', { n: fmt(target.kcal) })}</span>}
        {!target && <span className="font-semibold text-label-2">kcal</span>}
      </p>
      {target && (
        <>
          <div className="mt-3 h-2.5 overflow-hidden rounded-full bg-fill" aria-hidden>
            <div className="h-full rounded-full bg-label transition-[width] duration-500" style={{ width: `${Math.min(100, (eaten.kcal / target.kcal) * 100)}%` }} />
          </div>
          <p className="mt-2 text-footnote text-label-2">
            {left >= 0 ? t('Noch {n} kcal', { n: fmt(left) }) : t('{n} kcal über dem Ziel', { n: fmt(-left) })} · {t('Grundbedarf')} {fmt(target.base)}
            {target.trainingKcal > 0 && ` + ${t('Training')} ≈ ${fmt(target.trainingKcal)}`} kcal
          </p>
        </>
      )}
      <div className="mt-5 space-y-3">
        <Bar label={t('Protein')} value={eaten.protein} goal={target?.protein} unit="g" />
        <Bar label={t('Kohlenhydrate')} value={eaten.carbs} goal={target?.carbs} unit="g" />
        <Bar label={t('Fett')} value={eaten.fat} goal={target?.fat} unit="g" />
      </div>
    </section>
  )
}

/* ---------- Mahlzeiten ---------- */

function Meals({ entries, onAdd, onRemove }) {
  const groups = Object.keys(MEALS).filter((m) => m !== 'training' || entries.some((e) => e.meal === 'training'))
  return (
    <section aria-labelledby="meals-title" className="space-y-4">
      <div className="flex items-end justify-between gap-3 px-1">
        <h2 id="meals-title" className="text-title-2 font-bold">
          {t('Mahlzeiten')}
        </h2>
        <button
          data-magnetic
          onClick={() => onAdd(mealForNow())}
          aria-label={t('Eintrag')}
          className="expand-btn inline-flex h-11 min-w-11 items-center justify-center gap-1.5 rounded-full bg-label px-3 text-subhead font-semibold text-on-label hover:opacity-85"
        >
          <Plus className="size-5 shrink-0" aria-hidden /> <span className="expand-label">{t('Eintrag')}</span>
        </button>
      </div>
      <ol className="overflow-hidden rounded-3xl bg-surface">
        {groups.map((meal) => {
          const list = entries.filter((e) => e.meal === meal)
          const sum = totals(list)
          return (
            <li key={meal} className="border-separator [&:not(:first-child)]:border-t">
              <div className="flex items-center gap-3 py-2 pr-2 pl-5">
                <h3 className="flex-1 text-headline font-semibold">
                  {MEALS[meal]}
                  {list.length > 0 && <span className="ml-2 text-footnote font-normal text-label-2">{fmt(sum.kcal)} kcal</span>}
                </h3>
                <button
                  onClick={() => onAdd(meal)}
                  aria-label={t('{name} hinzufügen', { name: MEALS[meal] })}
                  className="grid size-11 place-items-center rounded-full text-label-2 hover:bg-fill hover:text-label"
                >
                  <Plus className="size-5" />
                </button>
              </div>
              {list.length === 0 ? (
                <p className="pb-4 pl-5 text-subhead text-label-2">{t('Noch nichts eingetragen')}</p>
              ) : (
                <ul className="pb-2">
                  {list.map((e) => (
                    <li key={e.id} className="flex items-center gap-2 pr-2 pl-5">
                      <div className="min-w-0 flex-1 py-1.5">
                        <p className="text-body">{e.name}</p>
                        <p className="text-footnote tabular-nums text-label-2">
                          {e.grams ? `${fmt(e.grams)} g · ` : ''}{t('P')} {fmt(e.protein || 0)} g · {t('KH')} {fmt(e.carbs || 0)} g · {t('F')} {fmt(e.fat || 0)} g
                        </p>
                      </div>
                      <span className="text-subhead font-semibold tabular-nums">{fmt(e.kcal)} kcal</span>
                      <button
                        onClick={() => onRemove(e)}
                        aria-label={t('{name} löschen', { name: e.name })}
                        className="grid size-11 shrink-0 place-items-center rounded-full text-label-2 hover:bg-fill hover:text-label"
                      >
                        <Trash2 className="size-[18px]" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </li>
          )
        })}
      </ol>
    </section>
  )
}

/* ---------- Verpflegung fürs Training ---------- */

function FuelPlanner({ sessions, profile, target }) {
  return (
    <section aria-labelledby="fuel-title" className="space-y-4">
      <h2 id="fuel-title" className="px-1 text-title-2 font-bold">
        {t('Training & Verpflegung')}
      </h2>
      {sessions.length === 0 ? (
        <div className="rounded-3xl bg-surface p-5 text-subhead text-label-2">
          {t('Kein Training an diesem Tag.')}
          {target && ` ${t('Ruhetag: Kohlenhydrate etwas niedriger ({n} g pro kg), Protein gleich hoch.', { n: target.carbsPerKg.toLocaleString(locale()) })}`}
        </div>
      ) : !profile ? (
        <div className="rounded-3xl bg-surface p-5 text-subhead text-label-2">{t('Mit deinem Gewicht im Profil siehst du hier, was du vor, während und nach dem Training essen und trinken solltest.')}</div>
      ) : (
        sessions.map((s) => <FuelCard key={s.id} session={s} weight={profile.weight} />)
      )}
    </section>
  )
}

function FuelCard({ session, weight }) {
  const sport = SPORTS[session.sport] ?? SPORTS.run
  const Icon = sport.icon
  const plan = fuelPlan(session, weight)
  const start = session.start
  return (
    <div className="rounded-3xl bg-surface p-5">
      <div className="flex items-center gap-2">
        <Icon className={`size-5 ${sport.text}`} aria-hidden />
        <p className="min-w-0 flex-1 text-headline font-semibold">{session.title}</p>
        <span className="text-footnote tabular-nums text-label-2">
          {start && `${start} · `}
          {fmtDuration(session.duration)} · ≈ {sessionKcal(session, weight).toLocaleString(locale())} kcal
        </span>
      </div>

      <ol className="mt-4 space-y-4">
        <Phase icon={Utensils} title={t('Vorher')} time={start && t('ca. {from}–{to}', { from: shiftTime(start, -150), to: shiftTime(start, -90) })}>
          {t('{carbs} g Kohlenhydrate, {fluid} ml trinken', { carbs: plan.before.carbs, fluid: plan.before.fluid })}
          <Hint>{plan.before.hint}</Hint>
        </Phase>
        {plan.during && (
          <Phase icon={plan.during.carbs > 0 ? Zap : Droplets} title={t('Unterwegs')} time={start && t('ab {time}', { time: shiftTime(start, 20) })}>
            {plan.during.carbs > 0 ? (
              <>
                {t(plan.during.gels === 1 ? '{perHour} g KH und {fluid} ml pro Stunde, gesamt ≈ {carbs} g ({gels} Gel à 25 g oder Sportgetränk)' : '{perHour} g KH und {fluid} ml pro Stunde, gesamt ≈ {carbs} g ({gels} Gels à 25 g oder Sportgetränk)', {
                  perHour: plan.during.carbsPerHour,
                  fluid: plan.during.fluidPerHour,
                  carbs: plan.during.carbs,
                  gels: plan.during.gels,
                })}
                , {(plan.during.fluid / 1000).toLocaleString(locale())} l
              </>
            ) : (
              <>≈ {(plan.during.fluid / 1000).toLocaleString(locale())} l</>
            )}
            <Hint>{plan.during.hint}</Hint>
          </Phase>
        )}
        <Phase icon={Clock} title={t('Danach')} time={start && t('bis {time}', { time: shiftTime(start, Number(session.duration) + 60) })}>
          {t('{carbs} g Kohlenhydrate + {protein} g Protein', { carbs: plan.after.carbs, protein: plan.after.protein })}
          <Hint>{plan.after.hint}</Hint>
        </Phase>
      </ol>
    </div>
  )
}

function Phase({ icon: Icon, title, time, children }) {
  return (
    <li className="flex gap-3">
      <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-fill" aria-hidden>
        <Icon className="size-[18px]" />
      </span>
      <div className="min-w-0 text-subhead">
        <p className="font-semibold">
          {title}
          {time && <span className="ml-1.5 font-normal tabular-nums text-label-2">{time}</span>}
        </p>
        <p>{children}</p>
      </div>
    </li>
  )
}

const Hint = ({ children }) => <span className="mt-0.5 block text-footnote text-label-2">{children}</span>

/* ---------- Eintrag hinzufügen ---------- */

const SHORT_MEALS = { breakfast: 'Früh', lunch: 'Mittag', dinner: 'Abend', snack: 'Snack', training: 'Training' } // Übersetzung beim Anzeigen
const GRAM_STEPS = [30, 50, 100, 150, 200, 250]

function FoodSheet({ defaultMeal, favorites, setFavorites, recent, onClose, onAdd }) {
  const [meal, setMeal] = useState(defaultMeal)
  const [mode, setMode] = useState('search') // 'search' | 'amount' | 'manual'
  const [query, setQuery] = useState('')
  const [db, setDb] = useState(null)
  const [dbError, setDbError] = useState(false)
  const [picked, setPicked] = useState(null) // { name, kcal, protein, carbs, fat } pro 100 g
  const [grams, setGrams] = useState('100')
  const [favorite, setFavorite] = useState(false)
  const [manual, setManual] = useState({ name: '', kcal: '', protein: '', carbs: '', fat: '' })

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

  useEffect(() => {
    loadFoodDb().then(setDb, () => setDbError(true))
  }, [])

  const results = db && query.trim().length >= 2 ? searchFoods(db, query) : []

  const num = (v) => (v === '' ? 0 : Number(String(v).replace(',', '.')) || 0)
  const g = num(grams)
  const picks = picked ? portion(picked, g) : null

  const manualMacros = { protein: num(manual.protein), carbs: num(manual.carbs), fat: num(manual.fat) }
  const autoKcal = kcalFromMacros(manualMacros)
  const manualKcal = manual.kcal === '' ? autoKcal : num(manual.kcal)

  const valid = mode === 'amount' ? g > 0 : mode === 'manual' ? manual.name.trim() && manualKcal > 0 : false

  const pick = (food, startGrams = 100) => {
    setPicked({ name: food.name, kcal: food.kcal, protein: food.protein, carbs: food.carbs, fat: food.fat })
    setGrams(String(startGrams))
    setMode('amount')
  }

  const saveFavorite = (entry) => {
    if (favorite && !favorites.some((f) => f.name.toLowerCase() === entry.name.toLowerCase() && f.grams === entry.grams)) {
      setFavorites((list) => [...list, { ...entry, id: uid() }])
    }
  }

  const submit = (e) => {
    e.preventDefault()
    if (!valid) return
    let entry
    if (mode === 'amount') {
      entry = { name: picked.name, grams: g, ...portion(picked, g) }
    } else {
      entry = { name: manual.name.trim(), kcal: Math.round(manualKcal), ...manualMacros }
    }
    saveFavorite(entry)
    onAdd({ ...entry, meal })
  }

  const field = 'mt-1 block w-full rounded-xl border border-separator bg-bg px-3 py-2.5 text-body text-label outline-none focus:border-label'
  const setM = (k) => (e) => setManual({ ...manual, [k]: e.target.value.replace(/[^\d.,]/g, '') })
  const title = mode === 'amount' ? t('Menge') : mode === 'manual' ? t('Manuell eingeben') : t('Lebensmittel')

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 sm:items-center sm:p-4" onClick={onClose}>
      <form
        role="dialog"
        aria-modal="true"
        aria-labelledby="food-sheet-title"
        onSubmit={submit}
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[92dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl bg-surface shadow-2xl sm:rounded-3xl"
      >
        <div className="grid shrink-0 grid-cols-[1fr_auto_1fr] items-center border-b border-separator px-2 py-1">
          {mode === 'search' ? (
            <button type="button" onClick={onClose} className="h-11 justify-self-start rounded-full px-3 text-body hover:bg-fill">
              {t('Abbrechen')}
            </button>
          ) : (
            <button type="button" onClick={() => setMode('search')} className="inline-flex h-11 items-center justify-self-start rounded-full pr-3 pl-1 text-body hover:bg-fill">
              <ChevronLeft className="size-5" aria-hidden /> {t('Suche')}
            </button>
          )}
          <h3 id="food-sheet-title" className="text-headline font-semibold">
            {title}
          </h3>
          {mode === 'search' ? (
            <span />
          ) : (
            <button type="submit" disabled={!valid} className="h-11 justify-self-end rounded-full px-3 text-body font-semibold hover:bg-fill disabled:opacity-30">
              {t('Hinzufügen')}
            </button>
          )}
        </div>

        <div className="shrink-0 space-y-3 px-5 pt-4">
          <div role="radiogroup" aria-label={t('Mahlzeit')} className="grid grid-cols-5 gap-1 rounded-2xl bg-fill p-1">
            {Object.keys(MEALS).map((m) => (
              <button
                type="button"
                key={m}
                role="radio"
                aria-checked={meal === m}
                aria-label={MEALS[m]}
                onClick={() => setMeal(m)}
                className={`h-10 rounded-xl text-footnote font-semibold transition-colors ${meal === m ? 'bg-surface text-label shadow-sm' : 'text-label-2 hover:text-label'}`}
              >
                {t(SHORT_MEALS[m])}
              </button>
            ))}
          </div>
          {mode === 'search' && (
            <div className="flex justify-end">
            <label className="search-roll relative block w-full overflow-hidden rounded-xl">
              <span className="sr-only">{t('Lebensmittel suchen')}</span>
              <Search className="search-icon pointer-events-none absolute top-[calc(50%-0.625rem)] left-3 size-5 text-label-2" aria-hidden />
              <input
                autoFocus
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={t('Lebensmittel suchen, z. B. Haferflocken')}
                enterKeyHint="search"
                className="block h-11 w-full rounded-xl bg-fill pr-3 pl-10 text-body text-label outline-none placeholder:text-label-2 focus:ring-2 focus:ring-label focus:ring-inset"
              />
            </label>
            </div>
          )}
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-5 pt-3 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
          {mode === 'search' && (
            <div className="space-y-5">
              {query.trim().length >= 2 ? (
                !db ? (
                  dbError ? (
                    <p className="py-6 text-center text-subhead text-label-2">{t('LockedIn konnte die Lebensmittel-Datenbank nicht laden. Bist du online?')}</p>
                  ) : (
                    <ul aria-label={t('Lade Datenbank …')} aria-busy="true" className="divide-y divide-separator overflow-hidden rounded-2xl bg-bg">
                      {[68, 52, 74, 46].map((w, i) => (
                        <li key={i} className="flex items-center gap-3 px-3 py-3">
                          <span className="min-w-0 flex-1 space-y-2">
                            <span className="skeleton block h-4" style={{ width: `${w}%` }} />
                            <span className="skeleton block h-3 w-1/2" />
                          </span>
                          <span className="skeleton block h-4 w-14" />
                        </li>
                      ))}
                    </ul>
                  )
                ) : results.length === 0 ? (
                  <p className="py-6 text-center text-subhead text-label-2">{t('Nichts gefunden. Probier ein anderes Wort oder gib die Werte manuell ein.')}</p>
                ) : (
                  <ul aria-label={t('Suchergebnisse')} className="reveal divide-y divide-separator overflow-hidden rounded-2xl bg-bg">
                    {results.map((f) => (
                      <li key={f.name}>
                        <button type="button" onClick={() => pick(f)} className="flex min-h-11 w-full items-center gap-3 px-3 py-2 text-left hover:bg-fill">
                          <span className="min-w-0 flex-1">
                            <span className="block text-body">{f.name}</span>
                            <span className="block text-footnote tabular-nums text-label-2">
                              {t('pro 100 g')} · {t('P')} {fmt1(f.protein)} · {t('KH')} {fmt1(f.carbs)} · {t('F')} {fmt1(f.fat)}
                            </span>
                            {f.note && <span className="block truncate text-caption text-label-2">{f.note}</span>}
                          </span>
                          <span className="shrink-0 text-subhead font-semibold tabular-nums">{f.kcal} kcal</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )
              ) : (
                <>
                  {favorites.length > 0 && (
                    <QuickList
                      title={t('Favoriten')}
                      items={favorites}
                      icon={Star}
                      onPick={(f) => onAdd({ name: f.name, ...(f.grams ? { grams: f.grams } : {}), kcal: f.kcal, protein: f.protein, carbs: f.carbs, fat: f.fat, meal })}
                      onRemove={(f) => setFavorites((list) => list.filter((x) => x.id !== f.id))}
                    />
                  )}
                  {recent.length > 0 && (
                    <QuickList
                      title={t('Zuletzt gegessen')}
                      items={recent}
                      icon={History}
                      onPick={(r) => (r.grams ? pick(per100Of(r), r.grams) : onAdd({ name: r.name, kcal: r.kcal, protein: r.protein, carbs: r.carbs, fat: r.fat, meal }))}
                    />
                  )}
                  {favorites.length === 0 && recent.length === 0 && (
                    <p className="py-4 text-center text-subhead text-label-2">{t('Über 7.000 Lebensmittel mit Nährwerten pro 100 g.')}</p>
                  )}
                </>
              )}

              <button type="button" onClick={() => setMode('manual')} className="h-11 w-full rounded-2xl bg-fill text-body font-semibold hover:opacity-80">
                {t('Manuell eingeben')}
              </button>
              {db && <p className="text-caption text-label-2">{db.attribution}</p>}
            </div>
          )}

          {mode === 'amount' && picked && (
            <div className="space-y-5">
              <div>
                <p className="text-headline font-semibold">{picked.name}</p>
                <p className="text-footnote tabular-nums text-label-2">
                  {t('pro 100 g')}: {picked.kcal} kcal · {t('P')} {fmt1(picked.protein)} · {t('KH')} {fmt1(picked.carbs)} · {t('F')} {fmt1(picked.fat)}
                </p>
              </div>
              <label className="flex items-center justify-between gap-3 text-subhead text-label-2">
                {t('Menge')}
                <span className="flex items-center gap-2">
                  <input
                    autoFocus
                    inputMode="decimal"
                    value={grams}
                    onChange={(e) => setGrams(e.target.value.replace(/[^\d.,]/g, '').slice(0, 5))}
                    onFocus={(e) => e.target.select()}
                    className="h-11 w-24 rounded-xl border border-separator bg-bg px-3 text-right text-body text-label tabular-nums outline-none focus:border-label"
                  />
                  g
                </span>
              </label>
              <div className="flex flex-wrap gap-2" aria-label={t('Menge schnell wählen')}>
                {GRAM_STEPS.map((step) => (
                  <button
                    type="button"
                    key={step}
                    onClick={() => setGrams(String(step))}
                    className={`h-9 rounded-full px-3 text-footnote font-semibold ${g === step ? 'bg-label text-on-label' : 'bg-fill text-label hover:opacity-80'}`}
                  >
                    {step} g
                  </button>
                ))}
              </div>
              <dl className="grid grid-cols-4 gap-2 rounded-2xl bg-bg p-3 text-center">
                {[
                  ['kcal', fmt(picks.kcal)],
                  [t('Protein'), `${fmt1(picks.protein)} g`],
                  [t('KH'), `${fmt1(picks.carbs)} g`],
                  [t('Fett'), `${fmt1(picks.fat)} g`],
                ].map(([label, value]) => (
                  <div key={label}>
                    <dt className="text-footnote text-label-2">{label}</dt>
                    <dd className="text-headline font-semibold tabular-nums">{value}</dd>
                  </div>
                ))}
              </dl>
              <FavoriteToggle checked={favorite} onChange={setFavorite} hint={t('mit dieser Menge')} />
            </div>
          )}

          {mode === 'manual' && (
            <div className="space-y-5">
              <label className="block text-subhead text-label-2">
                {t('Was hast du gegessen?')}
                <input autoFocus value={manual.name} onChange={(e) => setManual({ ...manual, name: e.target.value })} placeholder={t('z. B. {name}', { name: 'Pizza Margherita' })} className={field} />
              </label>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <label className="block text-subhead text-label-2">
                  kcal
                  <input inputMode="decimal" value={manual.kcal} onChange={setM('kcal')} placeholder={autoKcal ? `≈ ${autoKcal}` : '0'} className={field} />
                </label>
                <label className="block text-subhead text-label-2">
                  {t('Protein')} g
                  <input inputMode="decimal" value={manual.protein} onChange={setM('protein')} placeholder="0" className={field} />
                </label>
                <label className="block text-subhead text-label-2">
                  {t('KH')} g
                  <input inputMode="decimal" value={manual.carbs} onChange={setM('carbs')} placeholder="0" className={field} />
                </label>
                <label className="block text-subhead text-label-2">
                  {t('Fett')} g
                  <input inputMode="decimal" value={manual.fat} onChange={setM('fat')} placeholder="0" className={field} />
                </label>
              </div>
              <p className="text-footnote text-label-2">{t('Ohne kcal-Angabe rechnet LockedIn die kcal aus den Makros.')}</p>
              <FavoriteToggle checked={favorite} onChange={setFavorite} />
            </div>
          )}
        </div>
      </form>
    </div>
  )
}

const fmt1 = (v) => (Math.round(v * 10) / 10).toLocaleString(locale())

/** Werte pro 100 g aus einem Eintrag mit Grammangabe zurückrechnen */
const per100Of = (e) => {
  const f = 100 / e.grams
  return { name: e.name, kcal: Math.round(e.kcal * f), protein: e.protein * f, carbs: e.carbs * f, fat: e.fat * f }
}

function QuickList({ title, items, icon: Icon, onPick, onRemove }) {
  return (
    <div>
      <p className="text-subhead text-label-2">{title}</p>
      <ul className="mt-1.5 divide-y divide-separator overflow-hidden rounded-2xl bg-bg">
        {items.map((f) => (
          <li key={f.id ?? `${f.name}-${f.grams}`} className="flex items-center gap-1 pl-3">
            <button type="button" onClick={() => onPick(f)} className="flex min-h-11 min-w-0 flex-1 items-center gap-2 py-1.5 text-left">
              <Icon className="size-4 shrink-0 text-label-2" aria-hidden />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-body">
                  {f.name}
                  {f.grams ? <span className="text-label-2"> · {fmt(f.grams)} g</span> : null}
                </span>
                <span className="block text-footnote tabular-nums text-label-2">
                  {fmt(f.kcal)} kcal · {t('P')} {fmt(f.protein)} · {t('KH')} {fmt(f.carbs)} · {t('F')} {fmt(f.fat)}
                </span>
              </span>
              <Plus className="size-5 shrink-0 text-label-2" aria-hidden />
            </button>
            {onRemove && (
              <button
                type="button"
                onClick={() => onRemove(f)}
                aria-label={t('Favorit {name} entfernen', { name: f.name })}
                className="grid size-11 shrink-0 place-items-center rounded-full text-label-2 hover:bg-fill hover:text-label"
              >
                <Trash2 className="size-4" />
              </button>
            )}
          </li>
        ))}
      </ul>
    </div>
  )
}

function FavoriteToggle({ checked, onChange, hint }) {
  return (
    <div className="flex min-h-11 items-center gap-3 rounded-2xl bg-bg px-4 py-2">
      <Star className="size-5 shrink-0 text-label-2" aria-hidden />
      <span className="flex-1 text-body" aria-hidden>
        {t('Als Favorit speichern')}{hint && <span className="text-footnote text-label-2"> ({hint})</span>}
      </span>
      <Toggle label={t('Als Favorit speichern')} checked={checked} onChange={onChange} />
    </div>
  )
}
