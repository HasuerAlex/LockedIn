import { useEffect, useRef, useState } from 'react'
import { Plus, Check, Trash2, Copy, Repeat, ChevronDown, Star, NotebookPen, Zap, Route, Thermometer } from 'lucide-react'
import { SPORTS, WEEKDAYS, WEEKDAYS_LONG, addDays, fmtDate, fmtDuration, fmtHours, toKey, uid } from '../lib/utils'

import { weekSessions } from '../lib/week'
import { applySick, undoSick } from '../lib/trainingPlan'
import { num, t, translatedList } from '../lib/i18n'

export default function WeeklyPlan({ weekStart, today, plans, setPlans, recurring, setRecurring, recurringState, setRecurringState, dayNotes, setDayNotes, onDeleted, ftp, onFtp }) {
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

  return (
    <section aria-labelledby="plan-title" className="space-y-4">
      <div className="flex items-end justify-between gap-3 px-1">
        <h2 id="plan-title" className="text-title-2 font-bold">
          {t('Training')}
        </h2>
        <button
          onClick={() => setSheetDay(todayIdx >= 0 && todayIdx <= 6 ? todayIdx : 0)}
          className="inline-flex h-11 items-center gap-1.5 rounded-full bg-label px-4 text-subhead font-semibold text-on-label hover:opacity-85 active:opacity-70"
        >
          <Plus className="size-5" /> {t('Einheit')}
        </button>
      </div>

      {/* Zusammenfassung */}
      {sessions.length > 0 && (
      <div className="rounded-3xl bg-surface p-5">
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

        {bySport.length > 0 && (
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
        )}
      </div>
      )}

      {sessions.length === 0 && (
        <div className="rounded-3xl bg-surface p-5 text-subhead text-label-2">
          <p>{t('Für diese Woche ist noch nichts geplant. Füg mit „+“ deine erste Einheit hinzu.')}</p>
          {prevSessions.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-2">
            {(
              <button
                onClick={copyPrevWeek}
                className="inline-flex h-11 items-center gap-2 rounded-full bg-fill px-4 font-semibold text-label hover:opacity-80"
              >
                <Copy className="size-4" /> {t('Plan der Vorwoche übernehmen')}
              </button>
            )}
          </div>
          )}
        </div>
      )}

      {/* Tage */}
      <ol className="overflow-hidden rounded-3xl bg-surface">
        {WEEKDAYS_LONG.map((name, dayIdx) => {
          const date = addDays(weekStart, dayIdx)
          const isToday = dayIdx === todayIdx
          const daySessions = sessions.filter((s) => s.day === dayIdx)
          const dayMin = daySessions.reduce((a, s) => a + s.duration, 0)
          const dateKey = toKey(date)
          const entry = dayNotes[dateKey] ?? {}
          // Ruhetage (nichts geplant) haben keine Bewertung und keine Notizen
          const canNote = daySessions.length > 0 || entry.sick
          const open = canNote && expanded.has(dateKey)
          return (
            <li key={name} className="border-separator [&:not(:first-child)]:border-t">
              <div className="flex items-center gap-1 py-1 pr-2 pl-2">
                <h3 className="min-w-0 flex-1">
                  <button
                    onClick={() => canNote && toggleExpanded(dateKey)}
                    aria-expanded={canNote ? open : undefined}
                    aria-controls={canNote ? `day-${dateKey}` : undefined}
                    disabled={!canNote}
                    className="flex min-h-11 w-full items-center gap-2 rounded-xl px-1 text-left enabled:hover:bg-fill/60"
                  >
                    <ChevronDown
                      className={`size-5 shrink-0 text-label-2 transition-transform ${open ? '' : '-rotate-90'} ${canNote ? '' : 'invisible'}`}
                      aria-hidden
                    />
                    <span className="min-w-0 flex-1">
                      <span className="text-headline font-semibold">{name}</span>
                      {isToday && (
                        <span className="ml-2 rounded-full bg-label px-2 py-0.5 align-[2px] text-caption font-semibold text-on-label">
                          {t('Heute')}
                        </span>
                      )}
                      <span className="ml-2 text-footnote font-normal text-label-2">
                        {fmtDate(date)}
                        {dayMin > 0 && ` · ${fmtDuration(dayMin)}`}
                      </span>
                    </span>
                    {entry.rating > 0 && (
                      <span className="inline-flex shrink-0 items-center gap-0.5 text-footnote font-semibold text-label" aria-label={t('Bewertung {n} von 5', { n: entry.rating })}>
                        <Star className="size-4 fill-rating text-rating" aria-hidden />
                        {entry.rating}
                      </span>
                    )}
                    {entry.sick && (
                      <span className="inline-flex shrink-0 items-center gap-0.5 text-footnote font-semibold text-label">
                        <Thermometer className="size-4" aria-hidden />
                        {t('krank')}
                      </span>
                    )}
                    {canNote && entry.note && <NotebookPen className="size-4 shrink-0 text-label-2" aria-label={t('Notiz vorhanden')} />}
                  </button>
                </h3>
                <button
                  onClick={() => setSheetDay(dayIdx)}
                  aria-label={t('Einheit am {day} hinzufügen', { day: name })}
                  className="grid size-11 place-items-center rounded-full text-label-2 hover:bg-fill hover:text-label"
                >
                  <Plus className="size-5" />
                </button>
              </div>

              {daySessions.length === 0 ? (
                <p className="pb-4 pl-5 text-subhead text-label-2">{t('Nichts geplant')}</p>
              ) : (
                <ul className="pb-2">
                  {daySessions.map((s) => (
                    <SessionRow key={s.id} s={s} onToggle={() => toggle(s)} onEdit={() => setEditing(s)} onDelete={() => remove(s)}>
                      {s.test === 'ftp' && s.done && !s.recurring && (
                        <FtpResult
                          s={s}
                          ftp={ftp}
                          onSave={(watts) => {
                            updateWeek((list) => list.map((x) => (x.id === s.id ? { ...x, watts } : x)))
                            onFtp(Math.round(watts * 0.95))
                          }}
                        />
                      )}
                    </SessionRow>
                  ))}
                </ul>
              )}

              {open && (
                <DayDetails
                  id={`day-${dateKey}`}
                  entry={entry}
                  onSick={(sick) => setSick(dateKey, sick)}
                  onRate={(rating) => updateDay(dateKey, { rating })}
                  onNote={(note) => updateDay(dateKey, { note })}
                />
              )}
            </li>
          )
        })}
      </ol>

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
            { label: t('Nur diese Woche entfernen'), onSelect: () => skipThisWeek(deleting) },
            { label: t('Ab dieser Woche löschen'), onSelect: () => endFromThisWeek(deleting), destructive: true },
          ]}
        />
      )}
    </section>
  )
}

const RATING_WORDS = translatedList(['', 'Schlecht', 'Mäßig', 'Okay', 'Gut', 'Top'])

/** Aufgeklappter Bereich eines Tages: Sterne-Bewertung (nur an Trainingstagen) und Notiz */
function DayDetails({ id, entry, onRate, onNote, onSick }) {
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

  const rating = entry.rating ?? 0
  return (
    <div id={id} className="space-y-4 px-5 pt-1 pb-5">
      <div>
        <p className="text-subhead text-label-2" id={`${id}-rating`}>
          {t('Wie war das Training?')}
        </p>
        <div className="mt-1 flex items-center gap-1">
          <div role="radiogroup" aria-labelledby={`${id}-rating`} className="-ml-2.5 flex">
            {[1, 2, 3, 4, 5].map((n) => (
              <button
                key={n}
                role="radio"
                aria-checked={rating === n}
                aria-label={`${n === 1 ? t('1 Stern') : t('{n} Sterne', { n })}, ${RATING_WORDS[n]}`}
                onClick={() => onRate(rating === n ? 0 : n)}
                className="grid size-11 place-items-center rounded-full hover:bg-fill"
              >
                <Star className={`size-7 transition-colors ${n <= rating ? 'fill-rating text-rating' : 'text-label-2'}`} strokeWidth={1.75} />
              </button>
            ))}
          </div>
          <span className="text-subhead font-semibold" aria-live="polite">
            {RATING_WORDS[rating]}
          </span>
        </div>
      </div>

      <label className="flex items-center justify-between gap-3">
        <span>
          <span className="flex items-center gap-1.5 text-body">
            <Thermometer className="size-4 text-label-2" aria-hidden /> {t('Krank gewesen')}
          </span>
          <span className="block text-footnote text-label-2">
            {t('Wird beim Tag vermerkt, damit du später siehst, warum es weniger war.')}
          </span>
        </span>
        <input type="checkbox" checked={Boolean(entry.sick)} onChange={(e) => onSick(e.target.checked)} className="size-5 shrink-0 accent-[var(--color-label)]" />
      </label>

      <label className="block text-subhead text-label-2">
        {t('Notizen')}
        <textarea
          value={text}
          rows={3}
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
    </div>
  )
}

function SessionRow({ s, onToggle, onEdit, onDelete, children }) {
  const sport = SPORTS[s.sport] ?? SPORTS.run
  const Icon = sport.icon
  return (
    <li>
    <div className="flex items-center gap-1 pr-2 pl-2">
      <button
        role="checkbox"
        aria-checked={s.done}
        aria-label={t('{name} erledigt', { name: s.title })}
        onClick={onToggle}
        className="group grid size-11 shrink-0 place-items-center rounded-full"
      >
        <span
          className={`grid size-6 place-items-center rounded-full border-2 transition-colors ${
            s.done ? `${sport.bg} ${sport.border} text-on-tint` : 'border-label-2 group-hover:border-label'
          }`}
        >
          {s.done && <Check className="size-4" strokeWidth={3} />}
        </span>
      </button>

      <button
        type="button"
        onClick={onEdit}
        aria-label={t('{name} bearbeiten', { name: s.title })}
        className="min-w-0 flex-1 rounded-xl px-1 py-1.5 text-left transition-colors hover:bg-fill/60 active:bg-fill"
      >
        <span className={`block text-body ${s.done ? 'text-label-2 line-through' : ''}`}>{s.title}</span>
        <span className="flex flex-wrap items-center gap-x-1.5 text-footnote text-label-2">
          <span className={`inline-flex items-center gap-1 font-semibold ${sport.text}`}>
            <Icon className="size-3.5" aria-hidden />
            {sport.label}
          </span>
          <span aria-hidden>·</span>
          {s.start && <span className="tabular-nums">{s.start}</span>}
          {s.start && <span aria-hidden>·</span>}
          <span>{fmtDuration(s.duration)}</span>
          {s.intensity === 'high' && (
            <>
              <span aria-hidden>·</span>
              <span className="inline-flex items-center gap-0.5 font-semibold text-label">
                <Zap className="size-3.5" aria-hidden />
                {t('intensiv')}
              </span>
            </>
          )}
          {s.distance ? (
            <>
              <span aria-hidden>·</span>
              <span>{num(s.distance)} km</span>
            </>
          ) : null}
          {s.recurring && (
            <>
              <span aria-hidden>·</span>
              <span className="inline-flex items-center gap-1">
                <Repeat className="size-3.5" aria-hidden />
                {t('Wöchentlich')}
              </span>
            </>
          )}
          {s.plan && (
            <>
              <span aria-hidden>·</span>
              <span className="inline-flex items-center gap-1">
                <Route className="size-3.5" aria-hidden />
                {t('Plan')}
              </span>
            </>
          )}
        </span>
        {s.details && <span className={`mt-0.5 block text-footnote text-label-2 ${s.done ? 'line-through' : ''}`}>{s.details}</span>}
      </button>

      <button
        onClick={onDelete}
        aria-label={t('{name} löschen', { name: s.title })}
        className="grid size-11 shrink-0 place-items-center rounded-full text-label-2 hover:bg-fill hover:text-label"
      >
        <Trash2 className="size-[18px]" />
      </button>
    </div>
    {children}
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
      className="mb-2 ml-14 mr-3 flex flex-wrap items-center gap-2 rounded-2xl bg-bg p-3"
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

function AddSessionSheet({ initial, defaultDay, onClose, onAdd }) {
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
            <button
              type="button"
              role="switch"
              aria-checked={form.repeat}
              aria-label={t('Jede Woche wiederholen')}
              onClick={() => setForm({ ...form, repeat: !form.repeat })}
              className={`relative h-[31px] w-[51px] shrink-0 rounded-full transition-colors ${form.repeat ? 'bg-label' : 'bg-fill ring-1 ring-separator'}`}
            >
              <span
                className={`absolute top-0.5 left-0.5 size-[27px] rounded-full bg-surface shadow transition-transform ${
                  form.repeat ? 'translate-x-5' : ''
                }`}
              />
            </button>
          </label>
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
                a.destructive ? 'font-semibold text-[#d70015] dark:text-[#ff6961]' : 'text-label'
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
