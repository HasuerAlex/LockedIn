import { useEffect, useState } from 'react'
import { Minus, Plus, Clock, Coffee, Info, CalendarRange, Zap } from 'lucide-react'
import { SPORTS, fmtDuration } from '../lib/utils'
import { DEFAULT_PRODUCTS, GUT, TEMPS, calcFueling, fmtClock, schedule } from '../lib/fueling'
import { locale, t } from '../lib/i18n'

const fmt = (v) => Math.round(v).toLocaleString(locale())
const liters = (ml) => `${(ml / 1000).toLocaleString(locale(), { maximumFractionDigits: 1 })} l`
const KIND_LABEL = (products) => ({ gel: t(products.gel.name), drink: t(products.drink.name), bar: t(products.bar.name) })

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
  const products = { ...DEFAULT_PRODUCTS, ...s.products }
  const use = { gel: true, drink: true, bar: false, ...s.use }
  const gut = s.gut ?? 'normal'
  const salty = Boolean(s.salty)
  const saveSetting = (patch) => setSettings({ ...s, ...patch })

  const [race, setRace] = useState(false)
  const [temp, setTemp] = useState('mild')
  const [hours, setHours] = useState(2)
  const [caffeine, setCaffeine] = useState(false)
  const [weight, setWeight] = useState(profile?.weight ?? '')
  const [fromSession, setFromSession] = useState('')
  useEffect(() => {
    if (profile?.weight) setWeight((w) => (w === '' ? profile.weight : w))
  }, [profile?.weight])

  // Die Einheit bestimmt Dauer und Intensität; ohne gewählte Einheit gibt es kein Ergebnis
  const session = sessions.find((x) => x.key === fromSession) ?? null
  const intensity = session?.intensity ?? 'low' // ältere Einheiten ohne Angabe gelten als locker
  const w = Number(String(weight).replace(',', '.')) || 0
  const result = calcFueling({ race, intensity, temp, hours, weight: w || 70, gut, salty, caffeine, products, use })
  const slots = schedule(result.rows, hours)
  const labels = KIND_LABEL(products)

  const pickSession = (id) => {
    setFromSession(id)
    const sess = sessions.find((x) => x.key === id)
    if (!sess) return
    setHours(Math.max(0.5, Math.round((Number(sess.duration) / 60) * 2) / 2))
  }

  // Pro Stunde nur das Essen; das Getränk steht als Summe unter der Tabelle
  const itemText = (r) =>
    r.items.length || r.bottles
      ? [...(r.bottles ? [`${r.bottles} × ${t('Flasche')} ${labels.drink}`] : []), ...r.items.map((it) => `${it.count} × ${labels[it.kind]}`)].join(' + ')
      : r.sip
        ? t('aus der offenen Flasche weitertrinken')
        : r.carbs > 0
          ? t('nichts, kommt in der nächsten Stunde')
          : t('nichts nötig')
  const coveredCarbs = result.rows.reduce((a, r) => a + r.intake, 0)

  return (
    <div className="space-y-8">
      <div className="px-1">
        <h1 className="text-title-2 font-bold">Fueling</h1>
        <p className="text-subhead text-label-2">{t('Was du vor, während und nach einer langen Einheit oder einem Rennen brauchst.')}</p>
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

          <div>
            <p className="text-subhead text-label-2" id="hours-label">
              {t('Dauer')}
            </p>
            <div className="mt-1.5 flex items-center gap-2" role="group" aria-labelledby="hours-label">
              <button type="button" aria-label={t('30 Minuten weniger')} onClick={() => setHours((h) => Math.max(0.5, h - 0.5))} className="grid size-11 place-items-center rounded-full bg-fill hover:opacity-80">
                <Minus className="size-5" />
              </button>
              <span className="min-w-24 text-center text-title-3 font-bold tabular-nums" aria-live="polite">
                {fmtDuration(hours * 60)}
              </span>
              <button type="button" aria-label={t('30 Minuten mehr')} onClick={() => setHours((h) => Math.min(16, h + 0.5))} className="grid size-11 place-items-center rounded-full bg-fill hover:opacity-80">
                <Plus className="size-5" />
              </button>
            </div>
          </div>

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

          <Products products={products} use={use} onChange={(patch) => saveSetting(patch)} />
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
            <Stat label={t('Kohlenhydrate')} value={result.target ? `${result.target} g/h` : t('keine nötig')} sub={result.target ? t('ab der 2. Stunde') : t('Wasser reicht')} />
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
                      <td className="py-2.5 text-right font-semibold whitespace-nowrap tabular-nums">{use.gel || use.drink || use.bar ? r.intake : r.carbs} g</td>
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
            {(result.drink.bottles > 0 || coveredCarbs > 0) && (
              <div className="space-y-0.5 border-t border-separator px-5 py-3 text-subhead">
                {result.drink.bottles > 0 && (
                  <p>
                    <span className="font-semibold">{t('Laufend trinken:')}</span>{' '}
                    {t(result.drink.bottles === 1 ? 'insgesamt {n} Flasche {name} (je {ml} ml, zusammen {carbs} g KH)' : 'insgesamt {n} Flaschen {name} (je {ml} ml, zusammen {carbs} g KH)', {
                      n: result.drink.bottles.toLocaleString(locale()),
                      name: labels.drink,
                      ml: result.drink.ml,
                      carbs: result.drink.carbs,
                    })}
                  </p>
                )}
                <p className="text-footnote text-label-2">
                  {t('Deine Produkte ergeben {covered} g von {total} g. Was in einer Stunde fehlt, gleicht die nächste aus.', { covered: fmt(coveredCarbs), total: fmt(result.total.carbs) })}
                </p>
              </div>
            )}
            {result.capped && (
              <p className="border-t border-separator px-5 py-3 text-footnote text-label-2">
                {t('Begrenzt auf {max} g/h durch dein Darm-Training. Mit mehr Übung im Training verträgst du mehr.', { max: result.max })}
              </p>
            )}
          </div>

          {/* Einnahmeplan */}
          {slots.some((x) => x.pieces.length || x.sip) && (
            <div className="rounded-3xl bg-surface p-5">
              <h3 className="flex items-center gap-2 text-headline font-semibold">
                <Clock className="size-5" aria-hidden /> {t('Plan alle 20 Minuten')}
              </h3>
              <p className="text-footnote text-label-2">{t('Zeit ab Start. Das Getränk trinkst du laufend in kleinen Schlucken.')}</p>
              <ol className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-4">
                {slots.map((x) => (
                  <li key={x.minute} className="rounded-2xl bg-bg px-3 py-2">
                    <span className="block text-footnote font-semibold tabular-nums">{fmtClock(x.minute)}</span>
                    <span className="block text-subhead">
                      {x.pieces.length ? x.pieces.map((k) => labels[k]).join(' + ') : x.sip ? t('trinken') : '–'}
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

/** Eigene Produkte: Kohlenhydrate pro Stück bzw. pro Flasche */
function Products({ products, use, onChange }) {
  const [draft, setDraft] = useState(products)
  useEffect(() => setDraft(products), [JSON.stringify(products)]) // eslint-disable-line react-hooks/exhaustive-deps
  const commit = () => {
    const clean = Object.fromEntries(
      Object.entries(draft).map(([k, p]) => [k, { ...p, carbs: Math.max(1, Number(p.carbs) || DEFAULT_PRODUCTS[k].carbs), ...(k === 'drink' ? { ml: Math.max(100, Number(p.ml) || 500) } : {}) }]),
    )
    onChange({ products: clean })
  }
  const num = (k, field) => (
    <input
      inputMode="numeric"
      value={draft[k][field]}
      onChange={(e) => setDraft({ ...draft, [k]: { ...draft[k], [field]: e.target.value.replace(/\D/g, '').slice(0, 4) } })}
      onBlur={commit}
      aria-label={`${t(draft[k].name)}: ${field === 'ml' ? t('Milliliter pro Flasche') : t('Gramm Kohlenhydrate')}`}
      className="h-9 w-16 rounded-lg border border-separator bg-bg px-2 text-right text-subhead tabular-nums outline-none focus:border-label"
    />
  )
  const row = (k, extra) => (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2">
      <input
        type="checkbox"
        checked={use[k]}
        onChange={(e) => onChange({ use: { ...use, [k]: e.target.checked } })}
        aria-label={t('{name} verwenden', { name: t(draft[k].name) })}
        className="size-5 shrink-0 accent-[var(--color-label)]"
      />
      <span className="min-w-24 flex-1 text-body">{t(draft[k].name)}</span>
      <span className="ml-auto flex items-center gap-1.5 text-footnote text-label-2">
        {extra}
        {num(k, 'carbs')} g
      </span>
    </div>
  )
  return (
    <details className="group rounded-2xl bg-bg px-4 py-1">
      <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between text-body font-semibold">
        {t('Meine Produkte')}
        <span className="text-footnote font-normal text-label-2 group-open:hidden">
          {[use.drink && t('{n} g/Flasche', { n: products.drink.carbs }), use.gel && `${t(products.gel.name)} ${products.gel.carbs} g`, use.bar && `${t(products.bar.name)} ${products.bar.carbs} g`].filter(Boolean).join(' · ')}
        </span>
      </summary>
      <p className="text-footnote text-label-2">{t('Kohlenhydrate pro Stück, beim Getränk pro Flasche. Steht auf der Packung.')}</p>
      <div className="divide-y divide-separator">
        {row('drink', <>{num('drink', 'ml')} ml ·</>)}
        {row('gel')}
        {row('bar')}
      </div>
    </details>
  )
}
