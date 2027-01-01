import { useCallback, useEffect, useRef, useState } from 'react'
import { Bell, ChevronLeft, ChevronRight, Plus, Undo2, X } from 'lucide-react'
import Sidebar, { PageHeader } from './components/Sidebar'
import YearAgo from './components/YearAgo'
import GoalBanner from './components/GoalBanner'
import WeeklyPlan from './components/WeeklyPlan'
import HabitTracker, { DEFAULT_HABITS, isOldDefaultHabits, needsRename, renameDefaults } from './components/HabitTracker'
import AccountBar from './components/AccountBar'
import Landing from './components/Landing'
import Brand from './components/Brand'
import WeekSummary from './components/WeekSummary'
import { HabitHistory } from './components/HabitHistory'
import TabBar, { TABS } from './components/TabBar'
import FoodTracker from './components/FoodTracker'
import FuelingCalculator from './components/FuelingCalculator'
import PlanTab from './components/PlanTab'
import TodayTab from './components/TodayTab'
import { anchorOf, placeTests, planWeeks } from './lib/trainingPlan'
import { raceOf } from './lib/races'
import SettingsSheet from './components/SettingsSheet'
import { weekSessions, weekSummary } from './lib/week'
import { syncAvailable, useAuth, useSyncedState } from './lib/sync'
import { mondayOf, addDays, toKey, fmtDate, isoWeek, startOfDay, WEEKDAYS_LONG } from './lib/utils'
import { getLang, setLang, t } from './lib/i18n'
import { saveReminderLang } from './lib/push'
import { flushSync } from 'react-dom'
import { getTheme, switchTheme } from './lib/theme'
import { useSlideClass, withTransition } from './lib/motion'

function useToday() {
  const [today, setToday] = useState(() => startOfDay(new Date()))
  useEffect(() => {
    // Um Mitternacht (bzw. beim Zurückkehren in den Tab) aktualisieren
    const tick = () => {
      const now = startOfDay(new Date())
      setToday((t) => (t.getTime() === now.getTime() ? t : now))
    }
    const id = setInterval(tick, 60_000)
    document.addEventListener('visibilitychange', tick)
    return () => {
      clearInterval(id)
      document.removeEventListener('visibilitychange', tick)
    }
  }, [])
  return today
}

/**
 * Aktiver Bereich – ohne Anzeige in der Adresse.
 * Der Verlauf merkt sich den Bereich im history.state (Zurück-Taste funktioniert),
 * sessionStorage hält ihn beim Neuladen. Alte Links mit #fueling usw. öffnen noch den richtigen Bereich.
 */
const TAB_KEY = 'lockedin:tab'
const isTab = (id) => TABS.some((t) => t.id === id)

function useTab() {
  const [tab, setTabState] = useState(() => {
    const fromHash = window.location.hash.slice(1)
    if (isTab(fromHash)) return fromHash
    if (isTab(window.history.state?.tab)) return window.history.state.tab
    try {
      const saved = sessionStorage.getItem(TAB_KEY)
      if (isTab(saved)) return saved
    } catch {
      /* Speicher nicht verfügbar */
    }
    return 'training'
  })

  useEffect(() => {
    // Adresse ohne #… und aktuellen Bereich im Verlaufseintrag hinterlegen
    window.history.replaceState({ ...window.history.state, tab }, '', window.location.pathname + window.location.search)
    const onPop = (e) => setTabState(isTab(e.state?.tab) ? e.state.tab : 'training')
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    try {
      sessionStorage.setItem(TAB_KEY, tab)
    } catch {
      /* egal */
    }
  }, [tab])

  const setTab = (id) => {
    if (id === tab) return
    window.history.pushState({ tab: id }, '', window.location.pathname + window.location.search)
    setTabState(id)
    window.scrollTo({ top: 0 })
  }
  return [tab, setTab]
}

export default function App() {
  const today = useToday()
  const [tab, setTab] = useTab()
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [theme, setThemeState] = useState(getTheme) // 'system' | 'light' | 'dark'
  // Kreis-Animation vom Schalter aus (fromEl); flushSync, damit der neue Zustand im Übergangsbild schon steht
  const chooseTheme = (mode, fromEl) => switchTheme(mode, fromEl, () => flushSync(() => setThemeState(mode)))
  const [addSignal, setAddSignal] = useState(0) // „Einheit hinzufügen“ im Seitenkopf öffnet das Sheet im Kalender
  // Hinweis „Einheiten warten heute“: geschlossen gilt bis Tagesende (nur in diesem Tab des Browsers)
  const [bannerDay, setBannerDay] = useState(() => {
    try {
      return sessionStorage.getItem('lockedin:banner') || ''
    } catch {
      return ''
    }
  })
  const currentMonday = mondayOf(today)
  const [weekStart, setWeekStart] = useState(currentMonday)

  const { user, ready: authReady } = useAuth()
  // „Erst ohne Anmeldung ansehen“: gilt bis zum Schließen des Tabs
  const [guest, setGuest] = useState(() => {
    try {
      return sessionStorage.getItem('lockedin:guest') === '1'
    } catch {
      return false
    }
  })
  const startGuest = () => {
    try {
      sessionStorage.setItem('lockedin:guest', '1')
    } catch {
      /* egal */
    }
    setGuest(true)
  }
  useEffect(() => {
    if (!user) return
    try {
      sessionStorage.removeItem('lockedin:guest') // nach dem Abmelden wieder die Startseite
    } catch {
      /* egal */
    }
  }, [user])
  const [syncError, setSyncError] = useState(null)
  const onSyncError = useCallback((e) => setSyncError(e?.code || e?.message || t('unbekannt')), [])
  const [goal, setGoal, goalReady] = useSyncedState('goal', null, user, onSyncError)
  const [plans, setPlans, plansReady] = useSyncedState('plans', {}, user, onSyncError)
  const [habits, setHabits] = useSyncedState('habits', DEFAULT_HABITS, user, onSyncError)
  const [habitLog, setHabitLog] = useSyncedState('habitLog', {}, user, onSyncError)
  const [recurring, setRecurring, recurringReady] = useSyncedState('recurring', [], user, onSyncError)
  const [recurringState, setRecurringState, recurringStateReady] = useSyncedState('recurringState', {}, user, onSyncError)
  const [dayNotes, setDayNotes] = useSyncedState('dayNotes', {}, user, onSyncError)
  const [profile, setProfile] = useSyncedState('profile', {}, user, onSyncError)
  const [food, setFood] = useSyncedState('food', {}, user, onSyncError)
  const [foodFavorites, setFoodFavorites] = useSyncedState('foodFavorites', [], user, onSyncError)
  const [fuelSettings, setFuelSettings] = useSyncedState('fuelSettings', {}, user, onSyncError)
  const [trainingPlan, setTrainingPlan, trainingPlanReady] = useSyncedState('trainingPlan', null, user, onSyncError)
  // Tageswerte von WHOOP (schreibt nur der Server; die App liest nur)
  const [health] = useSyncedState('health', null, user, onSyncError)

  // Alle 6 Wochen FTP- und 5-km-Test automatisch eintragen – erst wenn alles aus der Cloud geladen ist,
  // und pro Woche nur einmal (was du danach änderst oder löschst, bleibt so)
  const allReady = goalReady && plansReady && recurringReady && recurringStateReady && trainingPlanReady
  useEffect(() => {
    if (!user || !allReady || !goal?.targetDate || trainingPlan?.autoTests === false) return
    const thisWeek = toKey(currentMonday)
    const nextWeek = toKey(addDays(currentMonday, 7))
    const todayIdx = (today.getDay() + 6) % 7
    const done = trainingPlan?.tests ?? {}
    const due = planWeeks({ ...goal, race: raceOf(goal) }, anchorOf(goal, thisWeek))
      .filter((w) => w.test && !done[w.weekKey] && (w.weekKey === thisWeek || (w.weekKey === nextWeek && todayIdx >= 5)))
    if (!due.length) return
    let data = { plans, recurring, recurringState }
    const tests = { ...done }
    for (const w of due) {
      data = { ...data, ...placeTests(data, w.weekKey, w.weekKey === thisWeek ? todayIdx : 0) }
      tests[w.weekKey] = toKey(today)
    }
    setPlans(data.plans)
    setRecurringState(data.recurringState)
    setTrainingPlan({ ...(trainingPlan ?? {}), tests })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, allReady, goal, trainingPlan, currentMonday.getTime()])

  // Sprache: gespeicherte Wahl aus dem Konto gilt auf allen Geräten, sonst die des Geräts
  const [lang, setLangState] = useState(getLang)
  const [savedLang, setSavedLang] = useSyncedState('language', null, user, onSyncError)
  useEffect(() => {
    if (savedLang && savedLang !== getLang()) {
      setLang(savedLang)
      setLangState(savedLang)
    }
  }, [savedLang])
  const chooseLang = (next) => {
    if (next === lang) return
    // Text blendet weich aus und in der neuen Sprache wieder ein (lib/motion.js)
    withTransition('lang', () =>
      flushSync(() => {
        setLang(next)
        setLangState(next)
      }),
    )
    if (user) {
      setSavedLang(next)
      saveReminderLang(user.uid, next)
    }
  }

  /** Ausdauer-Einheiten der gewählten Woche, Mo–So (für den Fueling-Rechner) */
  const fuelingSessions = () => {
    const list = []
    for (let i = 0; i < 7; i++) {
      const date = addDays(weekStart, i)
      const ofDay = sessionsFor(date)
      for (const s of ofDay) {
        if (s.sport === 'strength') continue
        list.push({ ...s, key: `${toKey(date)}-${s.id}`, dayName: WEEKDAYS_LONG[i], dateLabel: fmtDate(date), sameDay: ofDay.filter((x) => x.sport !== 'strength').length, upcoming: toKey(date) >= toKey(today) && !s.done })
      }
    }
    return list
  }

  /** Einheiten eines bestimmten Tages (für Ernährung) */
  const sessionsFor = (date) => {
    const dayIdx = (date.getDay() + 6) % 7
    return weekSessions({ plans, recurring, recurringState }, toKey(mondayOf(date))).filter((s) => s.day === dayIdx)
  }

  // Einmalige Umstellung: unveränderte alte Standard-Habits durch die neuen Grundpunkte ersetzen
  // (gleiche IDs für Wasser und Schlaf → deren Verlauf bleibt erhalten)
  useEffect(() => {
    if (!user) return
    if (isOldDefaultHabits(habits)) setHabits(DEFAULT_HABITS)
    else if (needsRename(habits)) setHabits(renameDefaults(habits)) // „Wasser getrunken“ → „3L Wasser getrunken“ usw.
  }, [user, habits, setHabits])

  // Widerrufen-Stapel: Löschen fragt nicht nach, lässt sich aber rückgängig machen.
  // Bleibt sichtbar, bis man ihn schließt (kein Timer).
  const [undoStack, setUndoStack] = useState([])
  const onDeleted = useCallback((message, restore) => setUndoStack((s) => [...s, { message, restore }]), [])
  const undo = () => {
    const last = undoStack.at(-1)
    if (!last) return
    last.restore()
    setUndoStack((s) => s.slice(0, -1))
  }
  useEffect(() => {
    const onKey = (e) => {
      if ((e.metaKey || e.ctrlKey) && !e.shiftKey && e.key.toLowerCase() === 'z' && !/INPUT|TEXTAREA/.test(document.activeElement?.tagName)) {
        e.preventDefault()
        undo()
      }
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  })

  const isCurrentWeek = toKey(weekStart) === toKey(currentMonday)
  const tabSlide = useSlideClass(TABS.findIndex((x) => x.id === tab))
  // Kalender: bis die Daten aus der Cloud da sind ein Skeleton; danach deckt der Schimmer den Kalender auf
  const calReady = !user || (plansReady && recurringReady)
  const sawSkeleton = useRef(false)
  if (!calReady) sawSkeleton.current = true
  const [calReveal, setCalReveal] = useState(false)
  useEffect(() => {
    if (calReady && sawSkeleton.current) {
      sawSkeleton.current = false
      setCalReveal(true)
    }
  }, [calReady])
  const openToday = sessionsFor(today).filter((s) => !s.done).length
  const weekEnd = addDays(weekStart, 6)

  // Wochenrückblick: vergangene Wochen immer, die laufende Woche ab Sonntag
  const weekKey = toKey(weekStart)
  const todayKey = toKey(today)
  const closeBanner = () => {
    setBannerDay(todayKey)
    try {
      sessionStorage.setItem('lockedin:banner', todayKey)
    } catch {
      /* egal */
    }
  }
  const showSummary = weekKey < toKey(currentMonday) || (isCurrentWeek && today.getDay() === 0)
  const summaryData = { plans, recurring, recurringState, habits, habitLog, dayNotes }
  const summary = showSummary ? weekSummary(summaryData, weekKey, todayKey) : null
  const previousSummary = summary ? weekSummary(summaryData, toKey(addDays(weekStart, -7)), todayKey) : null
  const lastUndo = undoStack.at(-1)

  // Wochenwahl: gleiche Woche im Training- und im Habits-Tab
  const weekNav = (
    <nav aria-label={t('Woche wählen')} className="flex items-center justify-between gap-2">
      <div className="flex items-center gap-1">
        <button
          onClick={() => setWeekStart(addDays(weekStart, -7))}
          aria-label={t('Vorherige Woche')}
          className="grid size-11 place-items-center rounded-full bg-surface hover:bg-fill"
        >
          <ChevronLeft className="size-5" />
        </button>
        <button
          onClick={() => setWeekStart(addDays(weekStart, 7))}
          aria-label={t('Nächste Woche')}
          className="grid size-11 place-items-center rounded-full bg-surface hover:bg-fill"
        >
          <ChevronRight className="size-5" />
        </button>
        <p className="ml-2" aria-live="polite">
          <span className="block text-headline font-semibold">
            {isCurrentWeek ? t('Diese Woche') : t('KW {n}', { n: isoWeek(weekStart) })}
          </span>
          <span className="block text-footnote text-label-2">
            {fmtDate(weekStart)} – {fmtDate(weekEnd, { day: '2-digit', month: '2-digit', year: 'numeric' })}
          </span>
        </p>
      </div>
      {!isCurrentWeek && (
        <button
          onClick={() => setWeekStart(currentMonday)}
          className="h-11 rounded-full bg-surface px-4 text-subhead font-semibold hover:bg-fill"
        >
          {t('Heute')}
        </button>
      )}
    </nav>
  )

  if (!authReady) return <div className="min-h-dvh" aria-busy="true" />
  // Nicht angemeldet: Startseite mit Slogan, außer man will die App erst so ansehen
  if (syncAvailable && !user && !guest) return <Landing lang={lang} setLang={chooseLang} theme={theme} setTheme={chooseTheme} onGuest={startGuest} />

  return (
    <div className="min-h-dvh pb-28 lg:pb-12 lg:pl-60" lang={lang}>
      <Sidebar tab={tab} setTab={setTab} user={user} onOpenSettings={() => setSettingsOpen(true)} />
      <main className="mx-auto max-w-5xl space-y-8 px-4 pt-[max(0.75rem,env(safe-area-inset-top))] sm:px-6 lg:px-10 lg:pt-8">
        <AccountBar
          brand={<Brand />}
          user={user}
          ready={authReady}
          error={syncError}
          clearError={() => setSyncError(null)}
          onOpenSettings={() => setSettingsOpen(true)}
        />
        <TabBar tab={tab} setTab={setTab} />
        <div key={tab} className={`space-y-8 ${tabSlide}`}>

        {tab === 'ernaehrung' && <PageHeader eyebrow={t('Ernährung')} title={t('Deine Ernährung')} subtitle={t('Mahlzeiten, Kalorien und Makros für jeden Tag.')} />}
        {tab === 'ernaehrung' && (
          <FoodTracker
            today={today}
            profile={profile}
            food={food}
            setFood={setFood}
            favorites={foodFavorites}
            setFavorites={setFoodFavorites}
            sessionsFor={sessionsFor}
            onDeleted={onDeleted}
            openSettings={() => setSettingsOpen(true)}
          />
        )}

        {tab === 'fueling' && <PageHeader eyebrow="Fueling" title={t('Deine Verpflegung')} subtitle={t('Was du während dem Training oder Rennen brauchst.')} />}
        {tab === 'fueling' && (
          <FuelingCalculator
            profile={profile}
            sessions={fuelingSessions()}
            weekNav={weekNav}
            settings={fuelSettings}
            setSettings={setFuelSettings}
            openSettings={() => setSettingsOpen(true)}
            goToTraining={() => setTab('training')}
          />
        )}

        {tab === 'training' && (
          <>
            {openToday > 0 && bannerDay !== todayKey && (
              <div role="status" className="flex items-center gap-3 rounded-2xl bg-surface py-2 pr-2 pl-4 text-subhead">
                <Bell className="size-4 shrink-0 text-label-2" aria-hidden />
                <p className="min-w-0 flex-1">
                  {openToday === 1 ? t('1 Einheit wartet heute noch auf dich.') : t('{n} Einheiten warten heute noch auf dich.', { n: openToday })}
                </p>
                <button onClick={closeBanner} aria-label={t('Hinweis schließen')} className="grid size-9 shrink-0 place-items-center rounded-full text-label-2 hover:bg-fill hover:text-label">
                  <X className="size-4" />
                </button>
              </div>
            )}
            <PageHeader
              eyebrow={t('Training')}
              title={t('Deine Woche')}
              subtitle={t('Jeden Tag dasselbe. Nach einem Jahr der Unterschied.')}
              action={
                <button
                  data-magnetic
                  onClick={() => setAddSignal((n) => n + 1)}
                  aria-label={t('Einheit hinzufügen')}
                  className="expand-btn inline-flex h-11 min-w-11 items-center justify-center gap-1.5 rounded-full bg-label px-3.5 text-subhead font-semibold text-on-label hover:opacity-85"
                >
                  <Plus className="size-4 shrink-0" aria-hidden />
                  <span className="expand-label">{t('Einheit hinzufügen')}</span>
                </button>
              }
            />
            <GoalBanner goal={goal} setGoal={setGoal} today={today} />
            {isCurrentWeek && (
              <YearAgo
                today={today}
                plans={plans}
                recurring={recurring}
                recurringState={recurringState}
                habits={habits}
                habitLog={habitLog}
                food={food}
                dayNotes={dayNotes}
              />
            )}
            {summary && !summary.isEmpty && (
              <WeekSummary
                summary={summary}
                previous={previousSummary}
                isCurrent={isCurrentWeek}
                weekLabel={`${t('KW {n}', { n: isoWeek(weekStart) })} · ${fmtDate(weekStart)} – ${fmtDate(weekEnd)}`}
              />
            )}
            {!calReady ? (
              <CalendarSkeleton />
            ) : (
            <div className={calReveal ? 'reveal' : ''} onAnimationEnd={(e) => e.target === e.currentTarget && setCalReveal(false)}>
            <WeeklyPlan
              weekStart={weekStart}
              today={today}
              plans={plans}
              setPlans={setPlans}
              recurring={recurring}
              setRecurring={setRecurring}
              recurringState={recurringState}
              setRecurringState={setRecurringState}
              dayNotes={dayNotes}
              setDayNotes={setDayNotes}
              onDeleted={onDeleted}
              ftp={trainingPlan?.settings?.ftp}
              onFtp={(ftp) => setTrainingPlan({ ...(trainingPlan ?? {}), settings: { runDistance: '5k', ...trainingPlan?.settings, ftp: String(ftp), ftpDate: todayKey } })}
              isCurrentWeek={isCurrentWeek}
              onPrevWeek={() => setWeekStart(addDays(weekStart, -7))}
              onNextWeek={() => setWeekStart(addDays(weekStart, 7))}
              onToday={() => setWeekStart(currentMonday)}
              addSignal={addSignal}
            />
            </div>
            )}
          </>
        )}

        {tab === 'heute' && <PageHeader eyebrow={t('Heute')} title={t('Dein Tag')} subtitle={t('Recovery, Schlaf, Strain und mehr von deiner Uhr')} />}
        {tab === 'heute' && <TodayTab user={user} health={health} today={today} />}

        {tab === 'plan' && (
          <PageHeader eyebrow={t('Saison')} title={t('Dein Weg zum Ziel')} subtitle={t('Phasen, Steigerung, leichte Wochen, Tests und deine Trainingszonen.')} />
        )}
        {tab === 'plan' && (
          <PlanTab
            goal={goal}
            today={today}
            plans={plans}
            setPlans={setPlans}
            recurring={recurring}
            recurringState={recurringState}
            setRecurringState={setRecurringState}
            planState={trainingPlan}
            setPlanState={setTrainingPlan}
            onDeleted={onDeleted}
            goToTraining={() => setTab('training')}
          />
        )}

        {tab === 'habits' && (
          <>
            <PageHeader eyebrow="Habits" title={t('Deine Gewohnheiten')} subtitle={t('Kleine Dinge, jeden Tag. Daraus wird der Unterschied.')} />
            {weekNav}
            <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-8 lg:grid-cols-[400px_minmax(0,1fr)]">
              <HabitTracker
                weekStart={weekStart}
                today={today}
                habits={habits}
                setHabits={setHabits}
                log={habitLog}
                setLog={setHabitLog}
                onDeleted={onDeleted}
              />
              {habits.length > 0 && (
                <section aria-labelledby="history-title" className="space-y-4">
                  <h2 id="history-title" className="px-1 text-title-2 font-bold">
                    {t('Verlauf')}
                  </h2>
                  <HabitHistory today={today} habits={habits} log={habitLog} />
                </section>
              )}
            </div>
          </>
        )}

        </div>
              </main>

      {lastUndo && (
        <div
          role="status"
          className="fixed inset-x-4 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-40 lg:bottom-[max(1rem,env(safe-area-inset-bottom))] mx-auto flex max-w-md items-center gap-1 rounded-2xl bg-label py-1.5 pr-1.5 pl-4 text-on-label shadow-2xl"
        >
          <p className="min-w-0 flex-1 truncate text-subhead">{lastUndo.message}</p>
          <button onClick={undo} className="inline-flex h-11 items-center gap-1.5 rounded-full px-3 text-subhead font-semibold hover:bg-on-label/15">
            <Undo2 className="size-4" /> {t('Widerrufen')}
          </button>
          <button
            onClick={() => setUndoStack([])}
            aria-label={t('Hinweis schließen')}
            className="grid size-11 place-items-center rounded-full hover:bg-on-label/15"
          >
            <X className="size-5" />
          </button>
        </div>
      )}
      {settingsOpen && <SettingsSheet user={user} profile={profile} setProfile={setProfile} lang={lang} setLang={chooseLang} theme={theme} setTheme={chooseTheme} onClose={() => setSettingsOpen(false)} />}
    </div>
  )
}

/** Platzhalter für den Kalender, solange die Daten laden */
function CalendarSkeleton() {
  return (
    <div aria-busy="true" aria-label={t('Lädt …')} className="overflow-hidden rounded-3xl bg-surface">
      <div className="flex items-center justify-between gap-4 border-b border-separator px-5 py-4">
        <div className="space-y-2">
          <span className="skeleton block h-3 w-20" />
          <span className="skeleton block h-5 w-52" />
        </div>
        <span className="skeleton block h-9 w-36 rounded-full" />
      </div>
      {[0, 1, 2, 3, 4, 5, 6].map((i) => (
        <div key={i} className="flex items-center gap-4 border-t border-separator px-5 py-3 first:border-t-0">
          <span className="w-10 space-y-1.5">
            <span className="skeleton block h-3 w-6" />
            <span className="skeleton block h-3 w-4" />
          </span>
          <span className="skeleton block h-9 rounded-full" style={{ width: `${[38, 0, 52, 30, 44, 0, 34][i] || 9}%` }} />
        </div>
      ))}
    </div>
  )
}
