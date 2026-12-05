import { useEffect, useState } from 'react'
import { Clock, Coffee, Info, CalendarRange, Zap, Minus, Plus, Trash2 } from 'lucide-react'
import { SPORTS, fmtDuration, uid } from '../lib/utils'
import { GUT, PRODUCT_TYPES, TEMPS, calcFueling, fmtClock, itemsOf } from '../lib/fueling'
import { locale, t } from '../lib/i18n'

const fmt = (v) => Math.round(v).toLocaleString(locale())
const liters = (ml) => `${(ml / 1000).toLocaleString(locale(), { maximumFractionDigits: 1 })} l`
const nameOf = (it) => t(it.name?.trim() || PRODUCT_TYPES[it.type]?.label || '')

/** Segment-Auswahl wie in iOS */
function Segments({ label, value, options, onChange }) {
  return (
    <div>
      <p className="text-subhead text-label-2">{label}</p>
      <div role="radiogroup" aria-label={label} className="mt-1.5 grid gap-1 rounded-2xl bg-fill p-1" style={{ gridTemplateColumns: `repeat(${Object.keys(options).length}, minmax(0, 1fr))` }}>
        {Object.entries(options).map(([key, o]) => (
          <button
            key={key}
            type="button"
            role="radio"
            aria-checked={value === key}
            title={o.hint}
            onClick={() => onChange(key)}
            className={`h-10 rounded-xl text-footnote font-semibold transition-colors ${value === key ? 'bg-surface text-label shadow-sm' : 'text-label-2 hover:text-label'}`}
          >
            {o.label ?? o}
          </button>
        ))}
      </div>
    </div>
  )
}

function Toggle({ label, hint, checked, onChange }) {
  return (
    <label className="flex min-h-11 cursor-pointer items-center gap-3">
      <span className="flex-1">
        <span className="block text-body">{label}</span>
        {hint && <span className="block text-footnote text-label-2">{hint}</span>}
      </span>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        onClick={() => onChange(!checked)}
        className={`relative h-[31px] w-[51px] shrink-0 rounded-full transition-colors ${checked ? 'bg-label' : 'bg-fill ring-1 ring-separator'}`}
      >
        <span className={`absolute top-0.5 left-0.5 size-[27px] rounded-full bg-surface shadow transition-transform ${checked ? 'translate-x-5' : ''}`} />
      </button>
    </label>
  )
}

export default function FuelingCalculator({ profile, sessions, weekNav, settings, setSettings, openSettings, goToTraining }) {
  const s = settings ?? {}
  const items = itemsOf(s)
  const gut = s.gut ?? 'normal'
  const salty = Boolean(s.salty)
  const saveSetting = (patch) => setSettings({ ...s, ...patch })

  const [race, setRace] = useState(false)
  const [temp, setTemp] = useState('mild')
  const [caffeine, setCaffeine] = useState(false)
  const [weight, setWeight] = useState(profile?.weight ?? '')
  const [picked, setPicked] = useState('')
  useEffect(() => {
    if (profile?.weight) setWeight((w) => (w === '' ? profile.weight : w))
  }, [profile?.weight])

  // Die Einheit bestimmt Dauer und Intensität; ohne gewählte Einheit gibt es kein Ergebnis
  // Ohne eigene Wahl: die nächste Einheit ab heute, sonst die erste der Woche
  const fromSession = sessions.some((x) => x.key === picked) ? picked : (sessions.find((x) => x.upcoming) ?? sessions[0])?.key ?? ''
  const session = sessions.find((x) => x.key === fromSession) ?? null
  const hours = session ? Math.max(0.25, (Number(session.duration) || 60) / 60) : 2 // genau die Dauer aus der Einheit
  const double = Boolean(session && session.sameDay > 1)
  const intensity = session?.intensity ?? 'low' // ältere Einheiten ohne Angabe gelten als locker
  const w = Number(String(weight).replace(',', '.')) || 0
  const result = calcFueling({ race, intensity, temp, hours, double, weight: w || 70, gut, salty, caffeine, items })
  const plan = result.plan

  const pickSession = (id) => setPicked(id)

  // Pro Stunde: was in dieser Stunde dran ist (Flaschen und Stücke)
  const itemText = (r) => {
    const counts = new Map()
    for (const e of r.events) {
      const label = e.type === 'drink' ? `${t('Flasche')} ${nameOf(e)}` : nameOf(e)
      counts.set(label, (counts.get(label) ?? 0) + 1)
    }
    if (counts.size) return [...counts].map(([label, n]) => `${n} × ${label}`).join(' + ')
    if (r.sip) return t('aus der offenen Flasche weitertrinken')
    if (r.carbs > 0) return items.length ? t('nichts, kommt in der nächsten Stunde') : t('trag unten ein, was du dabeihast')
    return t('nichts nötig')
  }
  const coveredCarbs = plan.intake

  return (
    <div className="space-y-8">
      <div className="px-1">
        <h1 className="text-title-2 font-bold">Fueling</h1>
        <p className="text-subhead text-label-2">{t('Was du während dem Training oder Rennen brauchst.')}</p>
      </div>

      {weekNav}

      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-8 lg:grid-cols-[380px_minmax(0,1fr)]">
        {/* Eingaben */}
        <section aria-labelledby="fuel-input-title" className="space-y-5 rounded-3xl bg-surface p-5">
          <h2 id="fuel-input-title" className="sr-only">
            {t('Eingaben')}
          </h2>

          {sessions.length === 0 ? (
            <div className="rounded-2xl bg-bg p-4 text-subhead">
              <p className="font-semibold">{t('Keine Ausdauer-Einheit in dieser Woche')}</p>
              <p className="text-label-2">{t('Der Rechner arbeitet mit einer geplanten Einheit. Blättere zu einer anderen Woche oder leg eine im Training an.')}</p>
              <button
                type="button"
                onClick={goToTraining}
                className="mt-3 inline-flex h-11 items-center gap-2 rounded-full bg-label px-4 font-semibold text-on-label hover:opacity-85"
              >
                <CalendarRange className="size-4" aria-hidden /> {t('Zum Training')}
              </button>
            </div>
          ) : (
            <label className="block text-subhead text-label-2">
              {t('Einheit')}
              <select
                value={session ? fromSession : ''}
                onChange={(e) => pickSession(e.target.value)}
                className="mt-1.5 block h-11 w-full rounded-xl bg-fill px-3 text-body text-label outline-none focus:ring-2 focus:ring-label"
              >
                <option value="" disabled>
                  {t('Einheit aus dem Plan wählen')}
                </option>
                {/* nach Wochentag gruppiert, Mo–So */}
                {[...new Set(sessions.map((x) => x.dayName))].map((day) => {
                  const ofDay = sessions.filter((x) => x.dayName === day)
                  return (
                    <optgroup key={day} label={`${day}, ${ofDay[0].dateLabel}`}>
                      {ofDay.map((x) => (
                        <option key={x.key} value={x.key}>
                          {x.title} · {SPORTS[x.sport]?.label} · {fmtDuration(x.duration)}
                          {x.intensity === 'high' ? ` · ${t('intensiv')}` : x.intensity === 'low' ? ` · ${t('locker')}` : ''}
                          {x.done ? ` · ${t('erledigt')}` : ''}
                        </option>
                      ))}
                    </optgroup>
                  )
                })}
              </select>
              {session && (
                <span className="mt-1.5 flex items-center gap-1 text-footnote">
                  {intensity === 'high' ? <Zap className="size-3.5" aria-hidden /> : null}
                  {session.intensity === 'high' ? t('Intensiv geplant') : session.intensity === 'low' ? t('Locker geplant') : t('Ohne Intensität geplant, zählt als locker')}
                </span>
              )}
            </label>
          )}

          <Segments label={t('Art')} value={race ? 'race' : 'training'} options={{ training: t('Training'), race: t('Wettkampf') }} onChange={(v) => setRace(v === 'race')} />
          <Segments label={t('Temperatur')} value={temp} options={TEMPS} onChange={setTemp} />

          {session && (
            <div className="flex items-center justify-between gap-3 text-subhead text-label-2">
              <span>
                {t('Dauer')}
                <span className="block text-footnote">{t('aus der Trainingseinheit')}</span>
              </span>
              <span className="text-title-3 font-bold text-label tabular-nums">{fmtDuration(hours * 60)}</span>
            </div>
          )}

          <label className="flex items-center justify-between gap-3 text-subhead text-label-2">
            <span>
              {t('Gewicht')}
              {profile?.weight && Number(weight) === profile.weight && <span className="block text-footnote">{t('aus deinem Profil')}</span>}
              {!profile?.weight && (
                <button type="button" onClick={openSettings} className="block text-footnote font-semibold text-label underline-offset-2 hover:underline">
                  {t('Im Profil speichern')}
                </button>
              )}
            </span>
            <span className="flex items-center gap-2">
              <input
                inputMode="decimal"
                value={weight}
                onChange={(e) => setWeight(e.target.value.replace(/[^\d.,]/g, '').slice(0, 5))}
                placeholder="70"
                aria-label={t('Gewicht in kg')}
                className="h-11 w-20 rounded-xl border border-separator bg-bg px-3 text-right text-body text-label tabular-nums outline-none focus:border-label"
              />
              kg
            </span>
          </label>

          <Segments label={t('Darm-Training')} value={gut} options={GUT} onChange={(v) => saveSetting({ gut: v })} />
          <p className="-mt-3 text-footnote text-label-2">{t('{hint}, höchstens {max} g pro Stunde.', { hint: GUT[gut].hint, max: GUT[gut].max })}</p>

          <div className="divide-y divide-separator">
            <Toggle label={t('Salziger Schweiß')} hint={t('Weiße Ränder auf Kleidung oder Haut')} checked={salty} onChange={(v) => saveSetting({ salty: v })} />
            {race && <Toggle label={t('Koffein einplanen')} hint={t('Nur wenn du es aus dem Training kennst')} checked={caffeine} onChange={setCaffeine} />}
          </div>

          <Products items={items} onChange={(next) => saveSetting({ items: next })} />
        </section>

        {/* Ergebnis */}
        <section aria-labelledby="fuel-result-title" className="space-y-5">
          <h2 id="fuel-result-title" className="sr-only">
            {t('Ergebnis')}
          </h2>
          {!session ? (
            <div className="rounded-3xl bg-surface p-6 text-center">
              <CalendarRange className="mx-auto size-8 text-label-2" aria-hidden />
              <p className="mt-2 text-headline font-semibold">{t('Wähl eine Einheit')}</p>
              <p className="text-subhead text-label-2">{t('Dauer und Intensität kommen aus deinem Trainingsplan. Danach siehst du hier, was du wann brauchst.')}</p>
            </div>
          ) : (
          <>

          <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Stat label={t('Kohlenhydrate')} value={result.target ? `${result.target} g/h` : t('keine nötig')} sub={result.target ? (double ? t('ab der 1. Stunde') : t('ab der 2. Stunde')) : t('Wasser reicht')} />
            <Stat label={t('Trinken')} value={`${fmt(result.fluidPerHour)} ml/h`} sub={TEMPS[temp]} />
            <Stat label={t('Natrium')} value={`${fmt(result.sodiumPerHour)} mg/h`} sub={t('{n} mg pro Liter', { n: result.sodiumPerL })} />
            <Stat label={t('Gesamt')} value={`${fmt(result.total.carbs)} g`} sub={t('{fluid} · {sodium} mg Natrium', { fluid: liters(result.total.fluid), sodium: fmt(result.total.sodium) })} />
          </dl>

          {/* Stunde für Stunde */}
          <div className="overflow-hidden rounded-3xl bg-surface">
            <table className="w-full text-subhead">
              <caption className="px-5 pt-4 text-left text-headline font-semibold">{t('Stunde für Stunde')}</caption>
              <thead>
                <tr className="text-left text-footnote text-label-2">
                  <th className="px-5 py-2 font-semibold">{t('Stunde')}</th>
                  <th className="py-2 text-right font-semibold">{t('KH')}</th>
                  <th className="py-2 pl-3 text-right font-semibold">{t('Trinken')}</th>
                  <th className="hidden py-2 pl-3 text-right font-semibold sm:table-cell">{t('Natrium')}</th>
                  <th className="px-5 py-2 font-semibold">{t('So deckst du es')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-separator">
                {result.rows.map((r) => {
                  return (
                    <tr key={r.hour} className="align-top">
                      <td className="px-5 py-2.5 tabular-nums">
                        {r.hour}.{r.share < 1 && <span className="block text-footnote text-label-2">{Math.round(r.share * 60)} min</span>}
                      </td>
                      <td className="py-2.5 text-right font-semibold whitespace-nowrap tabular-nums">{items.length ? r.intake : r.carbs} g</td>
                      <td className="py-2.5 pl-3 text-right whitespace-nowrap tabular-nums">{fmt(r.fluid)} ml</td>
                      <td className="hidden py-2.5 pl-3 text-right whitespace-nowrap tabular-nums sm:table-cell">{fmt(r.sodium)} mg</td>
                      <td className="px-5 py-2.5">
                        {itemText(r)}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
            {plan.needsCarbs && items.length > 0 && (
              <div className="space-y-1 border-t border-separator px-5 py-3 text-subhead">
                <p>{t('Deine Produkte ergeben {covered} g von {total} g.', { covered: fmt(coveredCarbs), total: fmt(plan.target) })}</p>
                {plan.need && <p className="font-semibold">{t('Nimm noch {n} × {name} mit, dann reicht es.', { n: plan.need.count, name: t(plan.need.name) })}</p>}
                {plan.limited && <p className="text-footnote text-label-2">{t('Mehr geht nicht, ohne über dein Darm-Limit zu kommen.')}</p>}
                {plan.leftover.length > 0 && (
                  <p className="text-footnote text-label-2">
                    {t('Übrig bleibt: {list}', { list: plan.leftover.map((x) => `${x.count} × ${nameOf(x)}`).join(', ') })}
                  </p>
                )}
              </div>
            )}
            {double && (
              <p className="border-t border-separator px-5 py-3 text-footnote text-label-2">
                {t('An diesem Tag steht noch eine Einheit. Deshalb rechnet LockedIn mit mehr Kohlenhydraten, damit die Speicher für beide reichen.')}
              </p>
            )}
            {result.capped && (
              <p className="border-t border-separator px-5 py-3 text-footnote text-label-2">
                {t('Begrenzt auf {max} g/h durch dein Darm-Training. Mit mehr Übung im Training verträgst du mehr.', { max: result.max })}
              </p>
            )}
          </div>

          {/* Einnahmeplan: jedes Stück mit Uhrzeit */}
          {plan.events.length > 0 && (
            <div className="rounded-3xl bg-surface p-5">
              <h3 className="flex items-center gap-2 text-headline font-semibold">
                <Clock className="size-5" aria-hidden /> {t('Dein Einnahmeplan')}
              </h3>
              <p className="text-footnote text-label-2">{t('Zeit ab Start. Getränke trinkst du laufend in kleinen Schlucken.')}</p>
              <ol className="mt-3 divide-y divide-separator">
                {plan.events.map((e, i) => (
                  <li key={i} className="flex items-baseline gap-4 py-2.5">
                    <span className="w-12 shrink-0 text-subhead font-semibold tabular-nums">{fmtClock(e.minute)}</span>
                    <span className="min-w-0 flex-1 text-body">
                      {e.type === 'water' ? t('Ab jetzt Wasser trinken') : e.type === 'drink' ? t('Flasche {name} öffnen', { name: nameOf(e) }) : nameOf(e)}
                      {e.type !== 'water' && (
                        <span className="block text-footnote text-label-2">
                          {e.type === 'drink' ? t('{ml} ml laufend trinken · {carbs} g KH', { ml: e.ml, carbs: e.carbs }) : `${PRODUCT_TYPES[e.type]?.label} · ${e.carbs} ${t('g KH')}`}
                        </span>
                      )}
                    </span>
                  </li>
                ))}
              </ol>
            </div>
          )}

          {/* Koffein (vorher/nachher-Karten vorerst ausgeblendet; Werte rechnet calcFueling weiter mit) */}
          {result.caffeine && (
            <div className="grid gap-3 sm:grid-cols-2">
              <Card icon={Coffee} title={t('Koffein')}>
                {t('Rund {total} mg (3 mg/kg): {before} mg etwa 45 min vor dem Start', { total: result.caffeine.total, before: result.caffeine.before })}
                {result.caffeine.during ? t(', {n} mg in der zweiten Hälfte', { n: result.caffeine.during }) : ''}. {t('Nicht mehr als im Training ausprobiert.')}
              </Card>
            </div>
          )}

          <p className="flex gap-2 px-1 text-footnote text-label-2">
            <Info className="mt-0.5 size-4 shrink-0" aria-hidden />
            <span>
              {t('Richtwerte aus der Sporternährung, keine Vorgabe. Neue Produkte und Mengen im Training testen, nie erst am Wettkampftag. Beim Triathlon nichts im Wasser: Plane die erste Einnahme für den Wechsel aufs Rad.')}
            </span>
          </p>
          </>
          )}
        </section>
      </div>
    </div>
  )
}

function Stat({ label, value, sub }) {
  return (
    <div className="rounded-2xl bg-surface p-3">
      <dt className="text-footnote text-label-2">{label}</dt>
      <dd className="mt-0.5 text-headline font-bold tabular-nums">{value}</dd>
      {sub && <dd className="text-footnote text-label-2">{sub}</dd>}
    </div>
  )
}

function Card({ icon: Icon, title, children }) {
  return (
    <div className="rounded-3xl bg-surface p-4">
      <p className="flex items-center gap-2 text-headline font-semibold">
        <Icon className="size-[18px]" aria-hidden /> {title}
      </p>
      <p className="mt-1 text-subhead">{children}</p>
    </div>
  )
}

/** Was du dabeihast: Name, Art, Kohlenhydrate pro Stück (bzw. Flasche) und Anzahl */
function Products({ items, onChange }) {
  const [draft, setDraft] = useState(items)
  useEffect(() => setDraft(items), [JSON.stringify(items)]) // eslint-disable-line react-hooks/exhaustive-deps
  const clean = (list) =>
    list.map((it) => {
      const type = PRODUCT_TYPES[it.type] ? it.type : 'gel'
      const out = { ...it, type, carbs: Math.max(0, Number(it.carbs) || 0), count: Math.max(0, Math.floor(Number(it.count) || 0)) }
      if (type === 'drink') out.ml = Math.max(100, Number(it.ml) || 500)
      else delete out.ml
      return out
    })
  const save = (list) => {
    setDraft(list)
    onChange(clean(list))
  }
  const patch = (id, change, commit) => {
    const list = draft.map((it) => (it.id === id ? { ...it, ...change } : it))
    commit ? save(list) : setDraft(list)
  }
  const add = () => save([...draft, { id: uid(), type: 'gel', name: '', carbs: PRODUCT_TYPES.gel.carbs, count: 1 }])
  const field = 'h-9 rounded-lg border border-separator bg-bg px-2 text-subhead outline-none focus:border-label'

  return (
    <div className="space-y-3">
      <div>
        <p className="text-body font-semibold">{t('Meine Produkte')}</p>
        <p className="text-footnote text-label-2">{t('Trag ein, was du dabeihast. LockedIn plant, wann du welches Stück nimmst. Kohlenhydrate stehen auf der Packung.')}</p>
      </div>
      <ul className="space-y-2">
        {draft.map((it) => (
          <li key={it.id} className="space-y-2 rounded-2xl bg-bg p-3">
            <div className="flex items-center gap-2">
              <input
                value={it.name}
                placeholder={PRODUCT_TYPES[it.type]?.label}
                onChange={(e) => patch(it.id, { name: e.target.value.slice(0, 40) })}
                onBlur={() => save(draft)}
                aria-label={t('Name')}
                className={`${field} min-w-0 flex-1 bg-surface`}
              />
              <button
                type="button"
                onClick={() => save(draft.filter((x) => x.id !== it.id))}
                aria-label={t('{name} entfernen', { name: nameOf(it) })}
                className="grid size-9 shrink-0 place-items-center rounded-full text-label-2 hover:bg-fill hover:text-label"
              >
                <Trash2 className="size-4" />
              </button>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-footnote text-label-2">
              <select
                value={it.type}
                onChange={(e) => {
                  const type = e.target.value
                  patch(
                    it.id,
                    {
                      type,
                      // Standardwert der neuen Art übernehmen, solange noch der alte Standardwert drinsteht
                      ...(Number(it.carbs) === PRODUCT_TYPES[it.type]?.carbs ? { carbs: PRODUCT_TYPES[type].carbs } : {}),
                      ...(type === 'drink' && !it.ml ? { ml: 500 } : {}),
                    },
                    true,
                  )
                }}
                aria-label={t('Art')}
                className={`${field} bg-surface text-label`}
              >
                {Object.entries(PRODUCT_TYPES).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v.label}
                  </option>
                ))}
              </select>
              <label className="flex items-center gap-1">
                <input
                  inputMode="numeric"
                  value={it.carbs}
                  onChange={(e) => patch(it.id, { carbs: e.target.value.replace(/\D/g, '').slice(0, 3) })}
                  onBlur={() => save(draft)}
                  aria-label={t('{name}: Gramm Kohlenhydrate', { name: nameOf(it) })}
                  className={`${field} w-14 bg-surface text-right text-label tabular-nums`}
                />
                {t('g KH')}
              </label>
              {it.type === 'drink' && (
                <label className="flex items-center gap-1">
                  <input
                    inputMode="numeric"
                    value={it.ml ?? ''}
                    onChange={(e) => patch(it.id, { ml: e.target.value.replace(/\D/g, '').slice(0, 4) })}
                    onBlur={() => save(draft)}
                    aria-label={t('{name}: Milliliter pro Flasche', { name: nameOf(it) })}
                    className={`${field} w-16 bg-surface text-right text-label tabular-nums`}
                  />
                  ml
                </label>
              )}
              <span className="ml-auto flex items-center gap-1" role="group" aria-label={t('Anzahl')}>
                <button
                  type="button"
                  onClick={() => patch(it.id, { count: Math.max(0, (Number(it.count) || 0) - 1) }, true)}
                  aria-label={t('{name}: eins weniger', { name: nameOf(it) })}
                  className="grid size-9 place-items-center rounded-full bg-surface text-label hover:opacity-80"
                >
                  <Minus className="size-4" />
                </button>
                <span className="min-w-10 text-center text-subhead font-semibold text-label tabular-nums" aria-live="polite">
                  {it.count} ×
                </span>
                <button
                  type="button"
                  onClick={() => patch(it.id, { count: Math.min(99, (Number(it.count) || 0) + 1) }, true)}
                  aria-label={t('{name}: eins mehr', { name: nameOf(it) })}
                  className="grid size-9 place-items-center rounded-full bg-surface text-label hover:opacity-80"
                >
                  <Plus className="size-4" />
                </button>
              </span>
            </div>
          </li>
        ))}
      </ul>
      <button type="button" onClick={add} className="inline-flex h-11 items-center gap-2 rounded-full bg-fill px-4 text-subhead font-semibold hover:opacity-80">
        <Plus className="size-4" aria-hidden /> {t('Produkt hinzufügen')}
      </button>
    </div>
  )
}
