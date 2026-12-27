import { useEffect, useRef, useState } from 'react'
import { Plus, Check, Trash2, Copy, Repeat, ChevronLeft, ChevronRight, ChevronUp, Star, MessageSquare, Zap, Thermometer } from 'lucide-react'
import HoldButton from './HoldButton'
import Toggle from './Toggle'
import Morph from './Morph'
import { useSlideClass } from '../lib/motion'
import { SPORTS, WEEKDAYS, WEEKDAYS_LONG, addDays, fmtDate, fmtDuration, fmtHours, toKey, uid } from '../lib/utils'

import { weekSessions } from '../lib/week'
import { applySick, undoSick } from '../lib/trainingPlan'
import { num, t, translatedList } from '../lib/i18n'

export default function WeeklyPlan({ weekStart, today, plans, setPlans, recurring, setRecurring, recurringState, setRecurringState, dayNotes, setDayNotes, onDeleted, ftp, onFtp, isCurrentWeek, onPrevWeek, onNextWeek, onToday, addSignal = 0 }) {
  const weekKey = toKey(weekStart)
  const ownSessions = plans[weekKey] ?? []
  const weekState = recurringState[weekKey] ?? {}
  // Wiederkehrende (Erledigt/Übersprungen gilt jeweils nur für diese Woche) + einmalige Einheiten
  const sessions = weekSessions({ plans, recurring, recurringState }, weekKey)
  const [sheetDay, setSheetDay] = useState(null) // null = Sheet geschlossen
  const [deleting, setDeleting] = useState(null) // wiederkehrende Einheit, für die gerade gefragt wird
  const [editing, setEditing] = useState(null) // Einheit im Bearbeiten-Fenster
  const [pendingEdit, setPendingEdit] = useState(null) // { session, changes } – Rückfrage bei wiederkehrenden Einheiten
  const [expanded, setExpanded] = useState(() => new Set()) // aufgeklappte Tage (Datum)
  const toggleExpanded = (key) =>
    setExpanded((set) => {
      const next = new Set(set)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })

  // Bewertung/Notiz eines Tages ändern; leere Einträge werden entfernt
  const updateDay = (dateKey, patch) =>
    setDayNotes((all) => {
      const entry = { ...(all[dateKey] ?? {}), ...patch }
      if (!entry.rating) delete entry.rating
      if (!entry.note?.trim()) delete entry.note
      if (!entry.sick) delete entry.sick
      const next = { ...all }
      if (Object.keys(entry).length) next[dateKey] = entry
      else delete next[dateKey]
      return next
    })

  const setWeekState = (id, value) =>
    setRecurringState((st) => {
      const week = { ...(st[weekKey] ?? {}) }
      if (value) week[id] = value
      else delete week[id]
      return { ...st, [weekKey]: week }
    })

  const updateWeek = (fn) => setPlans((p) => ({ ...p, [weekKey]: fn(p[weekKey] ?? []) }))
  const toggle = (session) =>
    session.recurring
      ? setWeekState(session.id, session.done ? null : 'done')
      : updateWeek((list) => list.map((s) => (s.id === session.id ? { ...s, done: !s.done } : s)))
  const add = ({ repeat, ...session }) =>
    repeat
      ? setRecurring((list) => [...list, { ...session, id: uid(), since: weekKey }])
      : updateWeek((list) => [...list, { ...session, id: uid(), done: false }])

  // Krank: Plan-Einheiten an diesem Tag fallen aus, die nächsten 3 Tage werden locker (zurücknehmbar)
  const setSick = (dateKey, sick) => {
    updateDay(dateKey, { sick })
    setPlans((p) => (sick ? applySick(p, dateKey) : undoSick(p, dateKey)))
  }

  /* ---------- Bearbeiten ---------- */

  // Einmalige Einheit ändern (oder mit „Jede Woche wiederholen“ zu einer wiederkehrenden machen)
  const editOneOff = (session, { repeat, ...changes }) => {
    const before = plans[weekKey] ?? []
    const restoreWeek = () => setPlans((p) => ({ ...p, [weekKey]: before }))
    if (repeat) {
      const newId = uid()
      updateWeek((list) => list.filter((s) => s.id !== session.id))
      setRecurring((list) => [...list, { ...changes, id: newId, since: weekKey }])
      if (session.done) setWeekState(newId, 'done')
      onDeleted(t('„{name}“ wiederholt sich jetzt', { name: changes.title }), () => {
        restoreWeek()
        setRecurring((list) => list.filter((r) => r.id !== newId))
        setWeekState(newId, null)
      })
    } else {
      updateWeek((list) => list.map((s) => (s.id === session.id ? { ...s, ...changes } : s)))
      onDeleted(t('„{name}“ geändert', { name: changes.title }), restoreWeek)
    }
  }

  // Wiederkehrend, nur diese Woche: Original hier auslassen, geänderte Kopie als einmalige Einheit
  const editRecurringThisWeek = (session, changes) => {
    const prevState = weekState[session.id] ?? null
    const newId = uid()
    setWeekState(session.id, 'skipped')
    updateWeek((list) => [...list, { ...changes, id: newId, done: session.done }])
    onDeleted(t('„{name}“ diese Woche geändert', { name: changes.title }), () => {
      setWeekState(session.id, prevState)
      updateWeek((list) => list.filter((s) => s.id !== newId))
    })
  }

  // Wiederkehrend, ab dieser Woche: altes Muster endet hier, neues beginnt (frühere Wochen bleiben)
  const editRecurringFromNow = (session, changes) => {
    const original = recurring.find((r) => r.id === session.id)
    const newId = uid()
    setRecurring((list) => {
      const rest = original.since >= weekKey ? list.filter((r) => r.id !== original.id) : list.map((r) => (r.id === original.id ? { ...r, until: weekKey } : r))
      return [...rest, { ...changes, id: newId, since: weekKey }]
    })
    if (session.done) setWeekState(newId, 'done')
    onDeleted(t('„{name}“ ab dieser Woche geändert', { name: changes.title }), () => {
      setRecurring((list) => [...list.filter((r) => r.id !== newId && r.id !== original.id), original])
      setWeekState(newId, null)
    })
  }

  // Wiederkehrend: nur in dieser Woche auslassen …
  const skipThisWeek = (session) => {
    const before = weekState[session.id] ?? null
    setWeekState(session.id, 'skipped')
    onDeleted(t('„{name}“ diese Woche entfernt', { name: session.title }), () => setWeekState(session.id, before))
  }
  // … oder ab dieser Woche beenden (frühere Wochen bleiben, wie sie waren)
  const endFromThisWeek = (session) => {
    const original = recurring.find((r) => r.id === session.id)
    const update = (until) => setRecurring((list) => list.map((r) => (r.id === session.id ? { ...r, until } : r)))
    if (original.since >= weekKey) setRecurring((list) => list.filter((r) => r.id !== session.id))
    else update(weekKey)
    onDeleted(t('„{name}“ ab dieser Woche gelöscht', { name: session.title }), () =>
      setRecurring((list) => (list.some((r) => r.id === original.id) ? list.map((r) => (r.id === original.id ? original : r)) : [...list, original])),
    )
  }

  // Löschen mit Animation: erst ausblenden, dann entfernen. Neu (oder per „Widerrufen“ zurück) erscheinende Einheiten springen an ihren Platz.
  const [leaving, setLeaving] = useState(() => new Set())
  const animateOut = (id, done) => {
    setLeaving((set) => new Set(set).add(id))
    setTimeout(() => {
      done()
      setLeaving((set) => {
        const next = new Set(set)
        next.delete(id)
        return next
      })
    }, 200)
  }
  const known = useRef({ weekKey: null, ids: new Set() })
  useEffect(() => {
    known.current = { weekKey, ids: new Set(sessions.map((s) => s.id)) }
  })
  const isNew = (id) => known.current.weekKey === weekKey && !known.current.ids.has(id)
  const slideClass = useSlideClass(weekStart.getTime())

  const remove = (session) => {
    if (session.recurring) return setDeleting(session)
    const index = ownSessions.findIndex((s) => s.id === session.id)
    updateWeek((list) => list.filter((s) => s.id !== session.id))
    onDeleted(t('„{name}“ gelöscht', { name: session.title }), () =>
      setPlans((p) => {
        const list = [...(p[weekKey] ?? [])]
        list.splice(index, 0, session)
        return { ...p, [weekKey]: list }
      }),
    )
  }

  const prevSessions = plans[toKey(addDays(weekStart, -7))] ?? [] // nur einmalige Einheiten
  const copyPrevWeek = () => updateWeek(() => prevSessions.map((s) => ({ ...s, id: uid(), done: false })))

  const plannedMin = sessions.reduce((a, s) => a + s.duration, 0)
  const doneMin = sessions.filter((s) => s.done).reduce((a, s) => a + s.duration, 0)
  const pct = plannedMin ? (doneMin / plannedMin) * 100 : 0

  const bySport = Object.keys(SPORTS)
    .map((key) => {
      const list = sessions.filter((s) => s.sport === key)
      return {
        key,
        planned: list.reduce((a, s) => a + s.duration, 0),
        done: list.filter((s) => s.done).reduce((a, s) => a + s.duration, 0),
      }
    })
    .filter((s) => s.planned > 0)

  const todayIdx = Math.round((today - weekStart) / 864e5)

  // „Einheit hinzufügen“ im Seitenkopf: Sheet für heute (bzw. Montag in anderen Wochen) öffnen
  const seenSignal = useRef(addSignal)
  useEffect(() => {
    if (addSignal === seenSignal.current) return
    seenSignal.current = addSignal
    setSheetDay(todayIdx >= 0 && todayIdx <= 6 ? todayIdx : 0)
  }, [addSignal, todayIdx])

  const doneCount = sessions.filter((s) => s.done).length
  const weekEnd = addDays(weekStart, 6)
  const rangeLabel = `${fmtDate(weekStart, { day: 'numeric', month: 'short' })} – ${fmtDate(weekEnd, { day: 'numeric', month: 'short', year: 'numeric' })}`

  return (
    <section aria-labelledby="plan-title" className="space-y-4">
      {/* Zusammenfassung */}
      {sessions.length > 0 && bySport.length > 0 && (
        <div data-spotlight className="rounded-3xl bg-surface p-5">
          <p className="text-subhead text-label-2">{t('Trainingsstunden diese Woche')}</p>
          <p className="mt-0.5 text-title-2 font-bold tabular-nums">
            {fmtHours(doneMin)} <span className="font-semibold text-label-2">{t('von {n} h', { n: fmtHours(plannedMin) })}</span>
          </p>
          <div
            role="progressbar"
            aria-label={t('Erledigte Trainingsstunden')}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(pct)}
            className="mt-3 h-2 overflow-hidden rounded-full bg-fill"
          >
            <div className="h-full rounded-full bg-label transition-[width] duration-500" style={{ width: `${pct}%` }} />
          </div>
          <ul className="mt-5 grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-4">
            {bySport.map(({ key, planned, done }) => {
              const sport = SPORTS[key]
              const Icon = sport.icon
              return (
                <li key={key}>
                  <div className="flex items-center gap-1.5 text-subhead font-semibold">
                    <Icon className={`size-4 ${sport.text}`} aria-hidden />
                    {sport.label}
                  </div>
                  <div className="mt-0.5 text-footnote tabular-nums text-label-2">
                    {t('{done} von {planned} h', { done: fmtHours(done), planned: fmtHours(planned) })}
                  </div>
                  <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-fill" aria-hidden>
                    <div className={`h-full rounded-full ${sport.bg} transition-[width] duration-500`} style={{ width: `${(done / planned) * 100}%` }} />
                  </div>
                </li>
              )
            })}
          </ul>
        </div>
      )}

      {sessions.length === 0 && prevSessions.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-3xl bg-surface p-5 text-subhead text-label-2">
          <p>{t('Für diese Woche ist noch nichts geplant.')}</p>
          <button onClick={copyPrevWeek} className="inline-flex h-11 items-center gap-2 rounded-full bg-fill px-4 font-semibold text-label hover:opacity-80">
            <Copy className="size-4" /> {t('Plan der Vorwoche übernehmen')}
          </button>
        </div>
      )}

      {/* Kalender: Kopf mit Woche und Navigation, darunter eine Zeile pro Tag */}
      <div data-spotlight className="overflow-hidden rounded-3xl bg-surface">
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3 border-b border-separator px-5 py-4">
          <div aria-live="polite">
            <p className="text-caption font-semibold tracking-[0.12em] text-label-2 uppercase">{isCurrentWeek ? t('Diese Woche') : t('Woche')}</p>
            <h2 id="plan-title" className="text-title-3 font-bold tracking-tight uppercase">
              {rangeLabel}
            </h2>
          </div>
          <div className="flex items-center gap-3">
            {sessions.length > 0 && (
              <p className="flex gap-3 text-footnote text-label-2 tabular-nums">
                <span>
                  <span className="font-semibold text-label">{fmtHours(plannedMin)}</span> {t('Std')}
                </span>
                <span>
                  <span className="font-semibold text-label">
                    {doneCount}/{sessions.length}
                  </span>{' '}
                  {t('erledigt')}
                </span>
              </p>
            )}
            <nav aria-label={t('Woche wählen')} className="flex items-center gap-0.5">
              <button onClick={onPrevWeek} aria-label={t('Vorherige Woche')} className="grid size-10 place-items-center rounded-full text-label-2 hover:bg-fill hover:text-label">
                <ChevronLeft className="size-5" />
              </button>
              <button
                onClick={onToday}
                disabled={isCurrentWeek}
                className="h-9 rounded-full border border-separator px-3.5 text-footnote font-semibold enabled:hover:bg-fill disabled:opacity-40"
              >
                {t('Heute')}
              </button>
              <button onClick={onNextWeek} aria-label={t('Nächste Woche')} className="grid size-10 place-items-center rounded-full text-label-2 hover:bg-fill hover:text-label">
                <ChevronRight className="size-5" />
              </button>
            </nav>
          </div>
        </div>

        <ol key={weekKey} className={slideClass}>
          {WEEKDAYS_LONG.map((name, dayIdx) => {
            const date = addDays(weekStart, dayIdx)
            const isToday = dayIdx === todayIdx
            const daySessions = sessions.filter((s) => s.day === dayIdx)
            const dateKey = toKey(date)
            const entry = dayNotes[dateKey] ?? {}
            // Ruhetage (nichts geplant) haben keine Bewertung und keine Notizen
            const trainingDay = daySessions.length > 0
            const open = trainingDay && expanded.has(dateKey)
            const withDetails = daySessions.filter((s) => s.details)
            const ftpTest = daySessions.find((s) => s.test === 'ftp' && s.done && !s.recurring)
            return (
              <li
                key={name}
                aria-label={`${name}, ${fmtDate(date)}${isToday ? `, ${t('Heute')}` : ''}`}
                aria-current={isToday ? 'date' : undefined}
                className={`border-separator [&:not(:first-child)]:border-t ${isToday ? 'bg-fill/70' : ''}`}
              >
                <div className="grid grid-cols-[3rem_1fr] items-center gap-x-3 gap-y-2 px-4 py-3 sm:grid-cols-[3.5rem_1fr_auto] sm:px-5">
                  <div className="row-span-2 self-start sm:row-span-1 sm:self-center" aria-hidden>
                    <p className="text-caption font-semibold tracking-[0.1em] text-label-2 uppercase">{WEEKDAYS[dayIdx]}</p>
                    <p className={`mt-0.5 text-caption font-normal tabular-nums ${isToday ? 'text-label' : 'text-label-2'}`}>{date.getDate()}</p>
                  </div>

                  <ul className="flex min-w-0 flex-wrap items-center gap-2">
                    {daySessions.map((s) => (
                      <SessionChip key={s.id} s={s} motion={leaving.has(s.id) ? 'leaving' : isNew(s.id) ? 'pop-in' : ''} onToggle={() => toggle(s)} onEdit={() => setEditing(s)} />
                    ))}
                    <li>
                      <button
                        onClick={() => setSheetDay(dayIdx)}
                        aria-label={t('Einheit am {day} hinzufügen', { day: name })}
                        className="expand-btn inline-flex h-9 min-w-9 items-center justify-center gap-1.5 rounded-full border border-dashed border-separator px-2.5 text-footnote font-semibold text-label-2 hover:border-label-2 hover:text-label"
                      >
                        <Plus className="size-4 shrink-0" aria-hidden />
                        <span className={`expand-label ${trainingDay ? 'max-sm:hidden' : ''}`}>{t('Einheit')}</span>
                      </button>
                    </li>
                  </ul>

                  <div className="col-start-2 flex items-center gap-0.5 sm:col-start-3 sm:row-start-1">
                    {trainingDay && <InlineRating rating={entry.rating ?? 0} day={name} onRate={(rating) => updateDay(dateKey, { rating })} />}
                    {trainingDay && (
                      <button
                        onClick={() => toggleExpanded(dateKey)}
                        aria-expanded={open}
                        aria-controls={`day-${dateKey}`}
                        aria-label={entry.note ? t('Notiz am {day} (vorhanden)', { day: name }) : t('Notiz am {day}', { day: name })}
                        className={`relative grid size-9 place-items-center rounded-full hover:bg-fill ${open || entry.note ? 'text-label' : 'text-label-2'}`}
                      >
                        <Morph on={open} from={MessageSquare} to={ChevronUp} className={`size-[18px] ${entry.note && !open ? 'fill-current/15' : ''}`} />
                        {entry.note && <span className="absolute top-1.5 right-1.5 size-1.5 rounded-full bg-label" aria-hidden />}
                      </button>
                    )}
                    <button
                      role="switch"
                      aria-checked={Boolean(entry.sick)}
                      onClick={() => setSick(dateKey, !entry.sick)}
                      aria-label={t('Krank am {day}', { day: name })}
                      title={t('Krank gewesen')}
                      className={`grid size-9 place-items-center rounded-full hover:bg-fill ${entry.sick ? 'bg-fill text-label' : 'text-label-2'}`}
                    >
                      <Thermometer className="size-[18px]" aria-hidden />
                    </button>
                  </div>
                </div>

                {(withDetails.length > 0 || ftpTest || entry.sick) && (
                  <div className="expand-in"><div className="space-y-2 pr-4 pb-3 pl-[4.75rem] sm:pr-5 sm:pl-[5.75rem]">
                    {entry.sick && (
                      <p className="flex items-center gap-1.5 text-footnote font-semibold">
                        <Thermometer className="size-4" aria-hidden /> {t('Krank')}
                      </p>
                    )}
                    {withDetails.map((s) => (
                      <p key={s.id} className={`text-footnote text-label-2 ${s.done ? 'line-through' : ''}`}>
                        <span className="font-semibold text-label">{s.title}:</span> {s.details}
                      </p>
                    ))}
                    {ftpTest && (
                      <FtpResult
                        s={ftpTest}
                        ftp={ftp}
                        onSave={(watts) => {
                          updateWeek((list) => list.map((x) => (x.id === ftpTest.id ? { ...x, watts } : x)))
                          onFtp(Math.round(watts * 0.95))
                        }}
                      />
                    )}
                  </div></div>
                )}

                {open && <DayNote id={`day-${dateKey}`} entry={entry} onNote={(note) => updateDay(dateKey, { note })} />}
              </li>
            )
          })}
        </ol>
      </div>

      {sheetDay !== null && (
        <AddSessionSheet
          defaultDay={sheetDay}
          onClose={() => setSheetDay(null)}
          onAdd={(s) => {
            add(s)
            setSheetDay(null)
          }}
        />
      )}

      {editing && (
        <AddSessionSheet
          initial={editing}
          defaultDay={editing.day}
          onClose={() => setEditing(null)}
          onDelete={() => {
            if (editing.recurring) remove(editing)
            else {
              const s = editing
              animateOut(s.id, () => remove(s))
            }
            setEditing(null)
          }}
          onAdd={(data) => {
            if (editing.recurring) {
              const { repeat, ...changes } = data // eslint-disable-line no-unused-vars
              setPendingEdit({ session: editing, changes })
            } else editOneOff(editing, data)
            setEditing(null)
          }}
        />
      )}

      {pendingEdit && (
        <ActionSheet
          title={t('„{name}“ wiederholt sich jede Woche. Wofür gilt die Änderung?', { name: pendingEdit.session.title })}
          onClose={() => setPendingEdit(null)}
          actions={[
            { label: t('Nur diese Woche'), onSelect: () => editRecurringThisWeek(pendingEdit.session, pendingEdit.changes) },
            { label: t('Ab dieser Woche'), onSelect: () => editRecurringFromNow(pendingEdit.session, pendingEdit.changes) },
          ]}
        />
      )}

      {deleting && (
        <ActionSheet
          title={t('„{name}“ wiederholt sich jede Woche.', { name: deleting.title })}
          onClose={() => setDeleting(null)}
          actions={[
            { label: t('Nur diese Woche entfernen'), onSelect: () => {
              const s = deleting
              animateOut(s.id, () => skipThisWeek(s))
            } },
            { label: t('Ab dieser Woche löschen'), onSelect: () => {
              const s = deleting
              animateOut(s.id, () => endFromThisWeek(s))
            }, destructive: true },
          ]}
        />
      )}
    </section>
  )
}

const RATING_WORDS = translatedList(['', 'Schlecht', 'Mäßig', 'Okay', 'Gut', 'Top'])

/** Sterne direkt in der Tageszeile (an Trainingstagen) */
function InlineRating({ rating, day, onRate }) {
  // Sterne nacheinander füllen (bzw. von hinten leeren), statt alle auf einmal
  const prev = useRef(rating)
  const from = prev.current
  useEffect(() => {
    prev.current = rating
  }, [rating])
  const changed = from !== rating
  return (
    <div role="radiogroup" aria-label={t('Bewertung {day}', { day })} className="flex">
      {[1, 2, 3, 4, 5].map((n) => {
        const filled = n <= rating
        const popping = changed && filled && n > from // neu dazugekommener Stern
        const dropping = changed && !filled && n <= from // gerade geleerter Stern
        // Reihenfolge: neu gefüllte Sterne von links nach rechts, geleerte von rechts nach links
        const delay = changed ? (rating > from ? Math.max(0, n - from - 1) * 120 : Math.max(0, from - n) * 90) : 0
        return (
          <button
            key={n}
            role="radio"
            aria-checked={rating === n}
            aria-label={`${n === 1 ? t('1 Stern') : t('{n} Sterne', { n })}, ${RATING_WORDS[n]}`}
            onClick={() => onRate(rating === n ? 0 : n)}
            className="grid size-8 place-items-center rounded-full hover:bg-fill"
          >
            {/* kein Neuaufbau (key) – sonst springen Farben ohne Übergang; die Animation startet, sobald die Klasse dazukommt */}
            <Star
              className={`size-[18px] ${filled ? 'fill-rating text-rating' : 'fill-transparent text-label-2'} ${popping ? 'star-pop' : dropping ? 'star-drop' : ''}`}
              style={{ animationDelay: `${delay}ms` }}
              strokeWidth={1.75}
            />
          </button>
        )
      })}
    </div>
  )
}

/** Aufgeklappte Notiz eines Trainingstages */
function DayNote({ id, entry, onNote }) {
  const [text, setText] = useState(entry.note ?? '')
  const focused = useRef(false)
  const timer = useRef(null)

  // Änderungen von anderen Geräten übernehmen, solange hier nicht getippt wird
  useEffect(() => {
    if (!focused.current) setText(entry.note ?? '')
  }, [entry.note])

  // Beim Tippen verzögert speichern (spart Schreibvorgänge), beim Verlassen sofort
  const save = (value) => {
    clearTimeout(timer.current)
    if ((value.trim() || '') !== (entry.note ?? '')) onNote(value.trim())
  }
  useEffect(() => () => clearTimeout(timer.current), [])

  return (
    <div id={id} className="expand-in"><div className="pr-4 pb-4 pl-[4.75rem] sm:pr-5 sm:pl-[5.75rem]">
      <label className="block text-footnote text-label-2">
        {t('Notizen')}
        <textarea
          value={text}
          rows={3}
          autoFocus={!entry.note}
          onFocus={() => (focused.current = true)}
          onChange={(e) => {
            const v = e.target.value
            setText(v)
            clearTimeout(timer.current)
            timer.current = setTimeout(() => save(v), 1000)
          }}
          onBlur={() => {
            focused.current = false
            save(text)
          }}
          placeholder={t('Wie hast du dich gefühlt? Puls, Wetter, Material …')}
          className="mt-1 block w-full resize-y rounded-xl border border-separator bg-bg px-3 py-2.5 text-body text-label outline-none placeholder:text-label-2/70 focus:border-label"
        />
      </label>
    </div></div>
  )
}

/** Dauer kompakt in Stunden: 45 → 0:45, 75 → 1:15, 180 → 3:00 */
const fmtClock = (min) => {
  const m = Math.round(Number(min) || 0)
  return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`
}

/** Einheit als Chip: Kreis zum Abhaken, Rest öffnet das Bearbeiten (dort auch Löschen) */
function SessionChip({ s, motion = '', onToggle, onEdit }) {
  const sport = SPORTS[s.sport] ?? SPORTS.run
  const Icon = sport.icon
  const meta = [sport.label, s.start, fmtDuration(s.duration), s.intensity === 'high' ? t('intensiv') : null, s.distance ? `${num(s.distance)} km` : null, s.recurring ? t('Wöchentlich') : null]
    .filter(Boolean)
    .join(', ')
  return (
    <li className={`flex h-9 max-w-full items-center rounded-full pr-1 transition-colors ${s.done ? `${sport.tint}` : 'bg-bg'} ${motion}`}>
      <button
        role="checkbox"
        aria-checked={s.done}
        aria-label={t('{name} erledigt', { name: s.title })}
        onClick={onToggle}
        className="group grid size-9 shrink-0 place-items-center rounded-full"
      >
        <span
          className={`grid size-6 place-items-center rounded-full border-2 transition-colors ${
            s.done ? `${sport.bg} ${sport.border} text-on-tint` : 'border-label-2 group-hover:border-label'
          }`}
        >
          <span className="morph" aria-hidden>
            <Check className="size-3.5" strokeWidth={3} data-on={String(Boolean(s.done))} />
          </span>
        </span>
      </button>
      <button
        type="button"
        onClick={onEdit}
        aria-label={`${t('{name} bearbeiten', { name: s.title })} (${meta})`}
        className="flex h-9 min-w-0 items-center gap-1.5 rounded-full pr-2.5 pl-0.5 text-left hover:opacity-75"
      >
        <Icon className={`size-4 shrink-0 ${sport.text}`} aria-hidden />
        <span className={`truncate text-subhead font-semibold ${s.done ? 'text-label-2' : ''}`}>{s.title}</span>
        <span className="shrink-0 text-footnote text-label-2 tabular-nums">{fmtClock(s.duration)} h</span>
        {s.intensity === 'high' && <Zap className="size-3.5 shrink-0 text-label" aria-hidden />}
        {s.recurring && <Repeat className="size-3 shrink-0 text-label-2" aria-hidden />}
      </button>
    </li>
  )
}

/** Nach dem FTP-Test: Ø-Watt der 20 min eintragen → neue FTP (95 %) landet im Saison-Tab */
function FtpResult({ s, ftp, onSave }) {
  const [watts, setWatts] = useState(s.watts ? String(s.watts) : '')
  const value = Math.round(Number(watts))
  const valid = value >= 50 && value <= 700
  const saved = s.watts && Math.round(s.watts * 0.95) === Number(ftp)
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        if (valid) onSave(value)
      }}
      className="flex flex-wrap items-center gap-2 rounded-2xl bg-bg p-3"
    >
      <label className="flex items-center gap-2 text-subhead">
        <span className="text-label-2">{t('Ø Watt der 20 min')}</span>
        <input
          type="number"
          inputMode="numeric"
          min={50}
          max={700}
          value={watts}
          onChange={(e) => setWatts(e.target.value)}
          className="w-20 rounded-lg bg-fill px-2 py-1.5 text-body tabular-nums outline-none focus-visible:ring-2 focus-visible:ring-label"
        />
      </label>
      {valid && <span className="text-subhead tabular-nums">→ {t('FTP {n} W', { n: Math.round(value * 0.95) })}</span>}
      {saved && value === s.watts ? (
        <span className="inline-flex items-center gap-1 text-subhead font-semibold">
          <Check className="size-4" aria-hidden />
          {t('Im Plan gespeichert')}
        </span>
      ) : (
        <button type="submit" disabled={!valid} className="rounded-full bg-label px-3 py-1.5 text-subhead font-semibold text-bg disabled:opacity-40">
          {t('Als FTP speichern')}
        </button>
      )}
    </form>
  )
}

function AddSessionSheet({ initial, defaultDay, onClose, onAdd, onDelete }) {
  const editMode = Boolean(initial)
  const [form, setForm] = useState(() =>
    initial
      ? {
          day: initial.day,
          sport: initial.sport,
          intensity: initial.intensity ?? 'low',
          title: initial.title ?? '',
          duration: String(initial.duration ?? 60),
          distance: initial.distance ? num(initial.distance, { useGrouping: false }) : '',
          start: initial.start ?? '',
          repeat: Boolean(initial.recurring),
        }
      : { day: defaultDay, sport: 'run', intensity: 'low', title: '', duration: '60', distance: '', start: '', repeat: false },
  )

  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose()
    document.addEventListener('keydown', onKey)
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = prevOverflow
    }
  }, [onClose])

  const duration = Number(form.duration)
  const distance = form.distance ? Number(String(form.distance).replace(',', '.')) : null
  const durationError = !duration || duration <= 0 ? t('Gib eine Dauer in Minuten ein.') : null
  const distanceError = form.distance && (!distance || distance < 0) ? t('Gib die Distanz als Zahl ein, z. B. 10,5.') : null
  const valid = !durationError && !distanceError

  const submit = (e) => {
    e.preventDefault()
    if (!valid) return
    onAdd({
      day: Number(form.day),
      sport: form.sport,
      title: form.title.trim() || SPORTS[form.sport].defaultTitle || t('{sport}-Einheit', { sport: SPORTS[form.sport].label }),
      duration,
      distance: form.sport === 'strength' ? null : distance,
      start: form.start || null,
      intensity: form.intensity,
      repeat: form.repeat,
    })
  }

  const field = 'mt-1 block w-full rounded-xl border border-separator bg-bg px-3 py-2.5 text-body text-label outline-none focus:border-label'

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 sm:items-center sm:p-4" onClick={onClose}>
      <form
        role="dialog"
        aria-modal="true"
        aria-labelledby="sheet-title"
        onSubmit={submit}
        onClick={(e) => e.stopPropagation()}
        className="max-h-[92dvh] w-full max-w-lg overflow-y-auto rounded-t-3xl bg-surface pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-2xl sm:rounded-3xl"
      >
        {/* Kopfzeile wie bei einem iOS-Sheet: Abbrechen · Titel · Hinzufügen */}
        <div className="sticky top-0 grid grid-cols-[1fr_auto_1fr] items-center border-b border-separator bg-surface px-2 py-1">
          <button type="button" onClick={onClose} className="h-11 justify-self-start rounded-full px-3 text-body hover:bg-fill">
            {t('Abbrechen')}
          </button>
          <h3 id="sheet-title" className="text-headline font-semibold">
            {editMode ? t('Einheit bearbeiten') : t('Neue Einheit')}
          </h3>
          <button
            type="submit"
            disabled={!valid}
            className="h-11 justify-self-end rounded-full px-3 text-body font-semibold hover:bg-fill disabled:opacity-30"
          >
            {editMode ? t('Speichern') : t('Hinzufügen')}
          </button>
        </div>

        <div className="space-y-5 px-5 pt-5">
          <fieldset>
            <legend className="text-subhead text-label-2">{t('Sportart')}</legend>
            <div className="mt-1.5 grid grid-cols-3 gap-1 rounded-2xl bg-fill p-1 sm:grid-cols-5">
              {Object.entries(SPORTS).map(([key, sp]) => {
                const Icon = sp.icon
                const active = form.sport === key
                return (
                  <button
                    type="button"
                    key={key}
                    aria-pressed={active}
                    onClick={() => setForm({ ...form, sport: key })}
                    className={`flex min-h-14 flex-col items-center justify-center gap-0.5 rounded-xl text-footnote font-semibold transition-colors ${
                      active ? 'bg-surface text-label shadow-sm' : 'text-label-2 hover:text-label'
                    }`}
                  >
                    <Icon className={`size-5 ${active ? sp.text : ''}`} aria-hidden />
                    {sp.label}
                  </button>
                )
              })}
            </div>
          </fieldset>

          <fieldset>
            <legend className="text-subhead text-label-2">{t('Intensität')}</legend>
            <div className="mt-1.5 grid grid-cols-2 gap-1 rounded-2xl bg-fill p-1">
              {[
                ['low', t('Locker'), t('Grundlage, ruhig, Erholung')],
                ['high', t('Intensiv'), t('Intervalle, Tempo, Wettkampf')],
              ].map(([key, label, hint]) => (
                <button
                  type="button"
                  key={key}
                  aria-pressed={form.intensity === key}
                  onClick={() => setForm({ ...form, intensity: key })}
                  className={`flex min-h-12 flex-col items-center justify-center rounded-xl px-2 transition-colors ${
                    form.intensity === key ? 'bg-surface text-label shadow-sm' : 'text-label-2 hover:text-label'
                  }`}
                >
                  <span className="text-footnote font-semibold">{label}</span>
                  <span className="text-caption">{hint}</span>
                </button>
              ))}
            </div>
          </fieldset>

          <fieldset>
            <legend className="text-subhead text-label-2">{t('Tag')}</legend>
            <div className="mt-1.5 grid grid-cols-7 gap-1 rounded-2xl bg-fill p-1">
              {WEEKDAYS.map((d, i) => (
                <button
                  type="button"
                  key={d}
                  aria-pressed={Number(form.day) === i}
                  aria-label={WEEKDAYS_LONG[i]}
                  onClick={() => setForm({ ...form, day: i })}
                  className={`h-11 rounded-xl text-subhead font-semibold transition-colors ${
                    Number(form.day) === i ? 'bg-surface text-label shadow-sm' : 'text-label-2 hover:text-label'
                  }`}
                >
                  {d}
                </button>
              ))}
            </div>
          </fieldset>

          <label className="block text-subhead text-label-2">
            {t('Titel')}
            <input
              autoFocus
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              placeholder={SPORTS[form.sport].example ?? t('{sport}-Einheit', { sport: SPORTS[form.sport].label })}
              enterKeyHint="done"
              className={field}
            />
          </label>

          <div className="grid grid-cols-2 gap-3">
            <label className="block text-subhead text-label-2">
              {t('Dauer in Minuten')}
              <input
                inputMode="numeric"
                value={form.duration}
                onChange={(e) => setForm({ ...form, duration: e.target.value.replace(/\D/g, '') })}
                aria-invalid={Boolean(durationError)}
                className={field}
              />
            </label>
            {form.sport !== 'strength' && (
              <label className="block text-subhead text-label-2">
                {t('Distanz in km')}
                <input
                  inputMode="decimal"
                  value={form.distance}
                  onChange={(e) => setForm({ ...form, distance: e.target.value })}
                  placeholder={t('optional')}
                  aria-invalid={Boolean(distanceError)}
                  className={field}
                />
              </label>
            )}
          </div>
          <div className="flex flex-wrap gap-2" aria-label={t('Dauer schnell wählen')}>
            {[30, 45, 60, 90, 120, 180].map((m) => (
              <button
                type="button"
                key={m}
                onClick={() => setForm({ ...form, duration: String(m) })}
                className={`h-9 rounded-full px-3 text-footnote font-semibold ${
                  Number(form.duration) === m ? 'bg-label text-on-label' : 'bg-fill text-label hover:opacity-80'
                }`}
              >
                {fmtDuration(m)}
              </button>
            ))}
          </div>

          {(durationError || distanceError) && (
            <p className="text-subhead text-label-2" role="alert">
              {durationError || distanceError}
            </p>
          )}

          {initial?.recurring ? (
            <p className="flex items-center gap-3 rounded-2xl bg-bg px-4 py-3 text-footnote text-label-2">
              <Repeat className="size-5 shrink-0" aria-hidden />
              {t('Wiederholt sich jede Woche. Beim Speichern fragt LockedIn, ob die Änderung nur für diese Woche gilt.')}
            </p>
          ) : (
          <label className="flex min-h-11 cursor-pointer items-center gap-3 rounded-2xl bg-bg px-4 py-2">
            <Repeat className="size-5 shrink-0 text-label-2" aria-hidden />
            <span className="flex-1">
              <span className="block text-body">{t('Jede Woche wiederholen')}</span>
              <span className="block text-footnote text-label-2">
                {t('Ab dieser Woche jeden {day}', { day: WEEKDAYS_LONG[Number(form.day)] })}
              </span>
            </span>
            <Toggle label={t('Jede Woche wiederholen')} checked={form.repeat} onChange={(repeat) => setForm({ ...form, repeat })} />
          </label>
          )}

          {editMode && onDelete && (
            <HoldButton onConfirm={onDelete} className="flex h-11 w-full items-center justify-center rounded-2xl bg-bg text-body font-semibold text-danger hover:bg-fill">
              <Trash2 className="size-[18px]" aria-hidden /> {t('Zum Löschen halten')}
            </HoldButton>
          )}
        </div>
      </form>
    </div>
  )
}

/** Auswahl mit mehreren Aktionen, unten eingeblendet (wie ein iOS-Aktionsblatt) */
function ActionSheet({ title, actions, onClose }) {
  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose()
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [onClose])

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-3 sm:items-center" onClick={onClose}>
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="action-title"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-sm space-y-2 pb-[env(safe-area-inset-bottom)]"
      >
        <div className="overflow-hidden rounded-2xl bg-surface">
          <p id="action-title" className="px-4 py-3 text-center text-footnote text-label-2">
            {title}
          </p>
          {actions.map((a, i) => (
            <button
              key={a.label}
              autoFocus={i === 0}
              onClick={() => {
                a.onSelect()
                onClose()
              }}
              className={`block h-14 w-full border-t border-separator text-body hover:bg-fill ${
                a.destructive ? 'font-semibold text-danger' : 'text-label'
              }`}
            >
              {a.label}
            </button>
          ))}
        </div>
        <button onClick={onClose} className="block h-14 w-full rounded-2xl bg-surface text-body font-semibold hover:bg-fill">
          {t('Abbrechen')}
        </button>
      </div>
    </div>
  )
}
