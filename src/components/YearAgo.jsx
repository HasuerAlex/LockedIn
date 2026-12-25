import { Star } from 'lucide-react'
import { SPORTS, WEEKDAYS_LONG, fmtDate, fmtDuration, fromKey, mondayOf, toKey } from '../lib/utils'
import { weekSessions } from '../lib/week'
import { totals } from '../lib/nutrition'
import { locale, t } from '../lib/i18n'

/** Derselbe Kalendertag ein Jahr früher (29. Februar → 28. Februar) */
export function yearAgoKey(today) {
  const y = today.getFullYear() - 1
  const m = today.getMonth()
  const last = new Date(y, m + 1, 0).getDate()
  return toKey(new Date(y, m, Math.min(today.getDate(), last)))
}

/** Alles, was an einem Tag eingetragen wurde */
function dayData(key, data) {
  const date = fromKey(key)
  const monday = mondayOf(date)
  const dayIdx = (date.getDay() + 6) % 7
  const sessions = weekSessions(data, toKey(monday)).filter((s) => s.day === dayIdx)
  const done = sessions.filter((s) => s.done)
  const trackedHabits = data.habits.filter((h) => data.habitLog[h.id] && Object.keys(data.habitLog[h.id]).some((k) => k <= key))
  const habitsDone = data.habits.filter((h) => data.habitLog[h.id]?.[key]).length
  const entries = data.food[key] ?? []
  const note = data.dayNotes[key] ?? {}
  return {
    date,
    dayIdx,
    done,
    minutes: done.reduce((a, s) => a + (Number(s.duration) || 0), 0),
    habitsDone,
    habitsTotal: Math.max(trackedHabits.length, habitsDone),
    kcal: entries.length ? totals(entries).kcal : null,
    rating: note.rating || 0,
    note: note.note || '',
    hasData: done.length > 0 || habitsDone > 0 || entries.length > 0 || note.rating > 0 || Boolean(note.note),
  }
}

/** „Same Days. Different Years.“ – heute im Vergleich zum selben Tag vor einem Jahr */
export default function YearAgo({ today, plans, recurring, recurringState, habits, habitLog, food, dayNotes }) {
  const data = { plans, recurring, recurringState, habits, habitLog, food, dayNotes }
  const then = dayData(yearAgoKey(today), data)
  if (!then.hasData) return null
  const now = dayData(toKey(today), data)

  const rows = [
    [t('Training'), (d) => (d.minutes ? fmtDuration(d.minutes) : '–')],
    ['Habits', (d) => (d.habitsTotal ? t('{n} von {total}', { n: d.habitsDone, total: d.habitsTotal }) : '–')],
    [t('Bewertung'), (d) => (d.rating ? <RatingValue n={d.rating} /> : '–')],
    [t('Kalorien'), (d) => (d.kcal != null ? `${d.kcal.toLocaleString(locale())} kcal` : '–')],
  ]

  return (
    <section data-spotlight aria-labelledby="year-ago-title" className="rounded-3xl bg-surface p-5 sm:p-6">
      <p lang="en" className="text-subhead text-label-2">
        Same Days. Different Years.
      </p>
      <h2 id="year-ago-title" className="text-title-2 font-bold">
        {t('Heute vor einem Jahr')}
      </h2>
      <p className="mt-0.5 text-subhead text-label-2">
        {WEEKDAYS_LONG[then.dayIdx]}, {fmtDate(then.date, { day: 'numeric', month: 'long', year: 'numeric' })}
      </p>

      <table className="mt-4 w-full max-w-lg text-left text-subhead">
        <thead>
          <tr className="text-footnote text-label-2">
            <th scope="col" className="pb-1.5 font-normal">
              <span className="sr-only">{t('Wert')}</span>
            </th>
            <th scope="col" className="pb-1.5 font-normal">
              {then.date.getFullYear()}
            </th>
            <th scope="col" className="pb-1.5 font-semibold text-label">
              {t('Heute')}
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map(([label, value]) => (
            <tr key={label} className="border-t border-separator">
              <th scope="row" className="py-2 pr-3 font-normal text-label-2">
                {label}
              </th>
              <td className="py-2 pr-3 tabular-nums">{value(then)}</td>
              <td className="py-2 font-semibold tabular-nums">{value(now)}</td>
            </tr>
          ))}
        </tbody>
      </table>

      {then.done.length > 0 && (
        <ul className="mt-4 grid gap-2 sm:grid-cols-2">
          {then.done.map((s) => {
            const sport = SPORTS[s.sport] ?? SPORTS.other
            const Icon = sport.icon
            return (
              <li key={s.id} className="flex items-center gap-3 rounded-2xl bg-bg p-3">
                <span className={`grid size-9 shrink-0 place-items-center rounded-full ${sport.tint} ${sport.text}`}>
                  <Icon className="size-5" aria-hidden />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">{s.title || sport.label}</span>
                  <span className="block text-footnote text-label-2 tabular-nums">
                    {[sport.label, s.duration ? fmtDuration(Number(s.duration)) : null, s.distance ? `${Number(s.distance).toLocaleString(locale())} km` : null]
                      .filter(Boolean)
                      .join(' · ')}
                  </span>
                </span>
              </li>
            )
          })}
        </ul>
      )}

      {then.note && (
        <blockquote className="mt-4 border-l-2 border-separator pl-3 text-subhead text-label-2 italic">{locale() === 'en-GB' ? `“${then.note}”` : `„${then.note}“`}</blockquote>
      )}
    </section>
  )
}

function RatingValue({ n }) {
  return (
    <span className="inline-flex items-center gap-1" aria-label={t('Bewertung {n} von 5', { n })}>
      <Star className="size-4 fill-rating text-rating" aria-hidden />
      {n}
    </span>
  )
}
