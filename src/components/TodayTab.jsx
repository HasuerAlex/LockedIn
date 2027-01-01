import { useEffect, useState } from 'react'
import { ChevronLeft, ChevronRight, RefreshCw, Unplug, X, HeartPulse, Moon, Flame, Footprints, Activity, Droplets, Thermometer, Wind, Gauge } from 'lucide-react'
import { addDays, fmtDate, fmtDuration, toKey } from '../lib/utils'
import { connectWhoop, disconnectWhoop, syncWhoop } from '../lib/whoop'
import { locale, t } from '../lib/i18n'
import ProgressButton from './ProgressButton'
import HoldButton from './HoldButton'

/*
 * Tab „Heute“: Tageswerte von WHOOP (Recovery, Schlaf, Strain, Kalorien, Schritte, HRV, Ruhepuls …)
 * für einen gewählten Tag, darunter der Verlauf der letzten 7 Tage.
 * Daten: users/{uid}/data/health (schreibt nur der Server, siehe functions/index.js).
 */

const num = (v, d = 0) => (v == null ? '–' : Number(v).toLocaleString(locale(), { maximumFractionDigits: d, minimumFractionDigits: d }))
const clock = (min) => (min == null ? '–' : `${Math.floor(min / 60)}:${String(Math.round(min % 60)).padStart(2, '0')}`)

// Recovery wie bei WHOOP: grün ab 67 %, gelb ab 34 %, sonst rot
const recoveryTone = (v) => (v == null ? 'text-label-2' : v >= 67 ? 'text-run' : v >= 34 ? 'text-rating' : 'text-danger')
const recoveryBg = (v) => (v == null ? 'bg-fill' : v >= 67 ? 'bg-run' : v >= 34 ? 'bg-rating' : 'bg-danger')

export default function TodayTab({ user, health, today }) {
  const connected = health?.provider === 'whoop'
  const [day, setDay] = useState(today)
  const [notice, setNotice] = useState(null)

  // Rückkehr von der WHOOP-Anmeldung: Ergebnis anzeigen und die Adresse aufräumen
  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    const result = params.get('whoop')
    if (!result) return
    setNotice(
      result === 'connected'
        ? t('WHOOP ist verbunden. Die letzten 30 Tage wurden geladen.')
        : result === 'denied'
          ? t('Du hast den Zugriff bei WHOOP nicht erlaubt.')
          : t('Die Verbindung mit WHOOP hat nicht geklappt. Versuch es bitte noch einmal.'),
    )
    params.delete('whoop')
    // Meldung nach ein paar Sekunden wieder ausblenden
    setTimeout(() => setNotice(null), 6000)
    const q = params.toString()
    window.history.replaceState(window.history.state, '', `${window.location.pathname}${q ? `?${q}` : ''}${window.location.hash}`)
  }, [])

  return (
    <div className="space-y-6">
      {notice && (
        <div role="status" className="flex items-center gap-3 rounded-2xl bg-surface py-2 pr-2 pl-4 text-subhead">
          <p className="min-w-0 flex-1">{notice}</p>
          <button onClick={() => setNotice(null)} aria-label={t('Hinweis schließen')} className="grid size-9 shrink-0 place-items-center rounded-full text-label-2 hover:bg-fill hover:text-label">
            <X className="size-4" />
          </button>
        </div>
      )}
      {connected && health.needsReconnect && <Reconnect />}
      {connected ? <Connected health={health} day={day} setDay={setDay} today={today} /> : <Connect user={user} />}
    </div>
  )
}

/**
 * Offizielles WHOOP-Symbol („Circle“ aus den WHOOP Digital Assets, developer.whoop.com/docs/developing/design-guidelines),
 * unverändert, nur in Schwarz bzw. Weiß je nach Button (currentColor); Mindestgröße laut Richtlinie 30 px.
 */
function WhoopMark() {
  return (
    <svg width="30" height="30" viewBox="0 0 30 30" fill="currentColor" className="shrink-0" aria-hidden>
      <path fillRule="evenodd" clipRule="evenodd" d="M15 28.5C22.4558 28.5 28.5 22.4558 28.5 15C28.5 7.54416 22.4558 1.5 15 1.5C7.54416 1.5 1.5 7.54416 1.5 15C1.5 22.4558 7.54416 28.5 15 28.5ZM15 30C23.2843 30 30 23.2843 30 15C30 6.71573 23.2843 0 15 0C6.71573 0 0 6.71573 0 15C0 23.2843 6.71573 30 15 30Z" />
      <path d="M6 9.5L8.55057 17.3372H10.1478L7.59855 9.5H6Z" />
      <path d="M22.4015 9.50004L19.1006 19.6442L17.3481 14.2602H15.7509L18.3015 22.1H19.9L24 9.50004H22.4015Z" />
      <path d="M10.1 22.1L14.2014 9.50004H15.7986L11.6986 22.1H10.1Z" />
      <path d="M29.5 29C29.5 28.4434 29.0566 28 28.5 28C27.9481 28 27.5 28.4434 27.5 29C27.5 29.5519 27.9481 30 28.5 30C29.0566 30 29.5 29.5519 29.5 29ZM29.3491 29C29.3491 29.467 28.9717 29.8491 28.5 29.8491C28.0283 29.8491 27.6509 29.467 27.6509 29C27.6509 28.5236 28.0283 28.1509 28.5 28.1509C28.9717 28.1509 29.3491 28.5236 29.3491 29ZM28.9717 29.5755L28.6651 29.1179C28.7311 29.1179 28.9575 29.033 28.9575 28.7783C28.9575 28.566 28.7783 28.4292 28.5849 28.4292H28.1179V29.5755H28.2783V29.1226H28.4764L28.7736 29.5755H28.9717ZM28.7925 28.7783C28.7925 28.8962 28.684 28.9764 28.5849 28.9764H28.2783V28.5708H28.5849C28.684 28.5708 28.7925 28.6509 28.7925 28.7783Z" />
    </svg>
  )
}

/** WHOOP hat den Zugriff beendet (z. B. abgelaufen oder entzogen): einmal neu verbinden, die Tageswerte bleiben */
function Reconnect() {
  const [busy, setBusy] = useState(false)
  return (
    <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-surface px-4 py-3 text-subhead">
      <p className="min-w-0 flex-1">{t('Die Verbindung zu WHOOP muss erneuert werden. Deine bisherigen Werte bleiben erhalten.')}</p>
      <ProgressButton
        busy={busy}
        onClick={async () => {
          setBusy(true)
          try {
            await connectWhoop()
          } catch {
            setBusy(false)
          }
        }}
        className="inline-flex h-10 items-center gap-2 rounded-full pr-4 pl-1.5 text-subhead font-semibold text-on-label hover:opacity-85"
      >
        <WhoopMark /> {t('Neu verbinden')}
      </ProgressButton>
    </div>
  )
}

function Connect({ user }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const start = async () => {
    setBusy(true)
    setError(null)
    try {
      await connectWhoop()
    } catch (e) {
      setBusy(false)
      setError(e.message === 'signed-out' ? t('Melde dich zuerst an.') : t('WHOOP ist gerade nicht erreichbar. Die Verbindung ist eventuell noch nicht fertig eingerichtet.'))
    }
  }
  return (
    <section className="rounded-3xl bg-surface p-6 sm:p-8">
      <span className="grid size-12 place-items-center rounded-2xl bg-fill" aria-hidden>
        <HeartPulse className="size-6" />
      </span>
      <h2 className="mt-4 text-title-2 font-bold">{t('Tagesdaten')}</h2>
      <p className="mt-1 max-w-xl text-subhead text-label-2">
        {t('Verbinde WHOOP oder Garmin.')}
      </p>
      {user ? (
        <ProgressButton
          busy={busy}
          onClick={start}
          className="mt-5 inline-flex h-12 items-center gap-2.5 rounded-full pr-5 pl-2 text-subhead font-semibold text-on-label hover:opacity-85"
        >
          <WhoopMark /> {t('Mit WHOOP verbinden')}
        </ProgressButton>
      ) : (
        <p className="mt-5 text-subhead font-semibold">{t('Melde dich an, um WHOOP zu verbinden.')}</p>
      )}
      {error && (
        <p role="alert" className="mt-3 text-subhead text-danger">
          {error}
        </p>
      )}
      <p className="mt-5 text-footnote text-label-2">{t('Es kann immer nur ein Anbieter verbunden sein. Im Moment ist WHOOP verfügbar, Garmin folgt.')}</p>
    </section>
  )
}

function Connected({ health, day, setDay, today }) {
  const days = health.days || {}
  const key = toKey(day)
  const d = days[key] || {}
  const isToday = key === toKey(today)
  const has = Object.keys(d).length > 0
  const week = Array.from({ length: 7 }, (_, i) => toKey(addDays(day, i - 6)))

  return (
    <>
      <nav aria-label={t('Tag wählen')} className="flex items-center gap-1">
        <button onClick={() => setDay(addDays(day, -1))} aria-label={t('Vorheriger Tag')} className="grid size-11 place-items-center rounded-full bg-surface hover:bg-fill">
          <ChevronLeft className="size-5" />
        </button>
        <button
          onClick={() => setDay(addDays(day, 1))}
          disabled={isToday}
          aria-label={t('Nächster Tag')}
          className="grid size-11 place-items-center rounded-full bg-surface enabled:hover:bg-fill disabled:opacity-40"
        >
          <ChevronRight className="size-5" />
        </button>
        <p className="ml-2" aria-live="polite">
          <span className="block text-headline font-semibold">{isToday ? t('Heute') : fmtDate(day, { weekday: 'long' })}</span>
          <span className="block text-footnote text-label-2">{fmtDate(day, { day: 'numeric', month: 'long', year: 'numeric' })}</span>
        </p>
      </nav>

      {!has ? (
        <p className="rounded-3xl bg-surface p-6 text-subhead text-label-2">{t('Für diesen Tag hat WHOOP noch keine Werte.')}</p>
      ) : (
        <>
          {/* Die drei wichtigsten Werte */}
          <div className="grid grid-cols-3 gap-3 sm:gap-4">
            <BigTile icon={HeartPulse} label="Recovery" value={d.recovery != null ? `${d.recovery} %` : '–'} tone={recoveryTone(d.recovery)}>
              {d.calibrating ? t('WHOOP kalibriert noch') : d.recovery == null ? null : d.recovery >= 67 ? t('Bereit für Belastung') : d.recovery >= 34 ? t('Mittel erholt') : t('Lieber locker')}
            </BigTile>
            <BigTile icon={Moon} label={t('Schlaf')} value={d.sleep ? `${clock(d.sleep.asleepMin)} h` : '–'}>
              {d.sleep?.performance != null ? t('Schlaf-Performance {n} %', { n: d.sleep.performance }) : null}
            </BigTile>
            <BigTile icon={Gauge} label="Strain" value={d.strain != null ? num(d.strain, 1) : '–'}>
              {d.strain != null ? t('von 21') : null}
            </BigTile>
          </div>

          {/* Weitere Tageswerte */}
          <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <SmallTile icon={Activity} label="HRV" value={d.hrv != null ? `${num(d.hrv)} ms` : '–'} />
            <SmallTile icon={HeartPulse} label={t('Ruhepuls')} value={d.rhr != null ? `${num(d.rhr)} bpm` : '–'} />
            <SmallTile icon={Flame} label={t('Kalorien')} value={d.kcal != null ? `${num(d.kcal)} kcal` : '–'} />
            <SmallTile icon={Footprints} label={t('Schritte')} value={d.steps != null ? num(d.steps) : '–'} />
            <SmallTile icon={Droplets} label={t('Blutsauerstoff')} value={d.spo2 != null ? `${num(d.spo2, 1)} %` : '–'} />
            <SmallTile icon={Thermometer} label={t('Hauttemperatur')} value={d.skinTemp != null ? `${num(d.skinTemp, 1)} °C` : '–'} />
            <SmallTile icon={Wind} label={t('Atemfrequenz')} value={d.sleep?.respiratoryRate != null ? `${num(d.sleep.respiratoryRate, 1)} /min` : '–'} />
            <SmallTile icon={HeartPulse} label={t('Puls Ø / max')} value={d.avgHr != null ? `${num(d.avgHr)} / ${num(d.maxHr)}` : '–'} />
          </dl>

          {d.sleep && <SleepStages sleep={d.sleep} />}
        </>
      )}

      {/* 7-Tage-Verlauf */}
      <section aria-labelledby="trend-title" className="rounded-3xl bg-surface p-5 sm:p-6">
        <h2 id="trend-title" className="text-headline font-semibold">
          {t('Letzte 7 Tage')}
        </h2>
        <div className="mt-4 grid grid-cols-2 gap-x-4 gap-y-6 lg:grid-cols-3">
          <Trend label="Recovery" unit="%" week={week} days={days} pick={(x) => x.recovery} max={100} selected={key} onSelect={setDay} colorOf={recoveryBg} />
          <Trend label={t('Schlaf')} unit="h" week={week} days={days} pick={(x) => x.sleep?.asleepMin} format={(v) => clock(v)} selected={key} onSelect={setDay} />
          <Trend label="Strain" unit="" week={week} days={days} pick={(x) => x.strain} max={21} format={(v) => num(v, 1)} selected={key} onSelect={setDay} />
          <Trend label="HRV" unit="ms" week={week} days={days} pick={(x) => x.hrv} selected={key} onSelect={setDay} />
          <Trend label={t('Ruhepuls')} unit="bpm" week={week} days={days} pick={(x) => x.rhr} selected={key} onSelect={setDay} />
          <Trend label={t('Schritte')} unit="" week={week} days={days} pick={(x) => x.steps} format={(v) => num(v)} selected={key} onSelect={setDay} />
        </div>
      </section>

      <Footer health={health} />
    </>
  )
}

function BigTile({ icon: Icon, label, value, tone = '', children }) {
  return (
    <section className="min-w-0 rounded-3xl bg-surface p-4 sm:p-5">
      <p className="flex items-center gap-1.5 truncate text-footnote text-label-2 sm:text-subhead">
        <Icon className="size-4 shrink-0" aria-hidden /> {label}
      </p>
      <p className={`mt-1 text-title-2 font-bold tabular-nums sm:text-large-title ${tone}`}>{value}</p>
      {children && <p className="text-caption text-label-2 sm:text-footnote">{children}</p>}
    </section>
  )
}

function SmallTile({ icon: Icon, label, value }) {
  return (
    <div className="rounded-2xl bg-surface p-4">
      <dt className="flex items-center gap-1.5 text-footnote text-label-2">
        <Icon className="size-3.5" aria-hidden /> {label}
      </dt>
      <dd className="mt-0.5 text-headline font-semibold tabular-nums">{value}</dd>
    </div>
  )
}

function SleepStages({ sleep }) {
  const parts = [
    ['deepMin', t('Tief'), 'bg-heat-4'],
    ['remMin', 'REM', 'bg-heat-3'],
    ['lightMin', t('Leicht'), 'bg-heat-2'],
    ['awakeMin', t('Wach'), 'bg-heat-1'],
  ].filter(([k]) => sleep[k] > 0)
  const total = parts.reduce((a, [k]) => a + sleep[k], 0)
  if (!total) return null
  return (
    <section aria-labelledby="stages-title" className="rounded-3xl bg-surface p-5 sm:p-6">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="stages-title" className="text-headline font-semibold">
          {t('Schlafphasen')}
        </h2>
        <p className="text-footnote text-label-2">
          {t('Im Bett {t} h', { t: clock(sleep.inBedMin) })}
          {sleep.efficiency != null && ` · ${t('Effizienz {n} %', { n: sleep.efficiency })}`}
        </p>
      </div>
      <div className="mt-3 flex h-3 gap-0.5 overflow-hidden rounded-full" aria-hidden>
        {parts.map(([k, , bg]) => (
          <div key={k} className={bg} style={{ width: `${(sleep[k] / total) * 100}%` }} />
        ))}
      </div>
      <dl className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-footnote">
        {parts.map(([k, label, bg]) => (
          <div key={k} className="flex items-center gap-1.5">
            <span className={`size-2 rounded-full ${bg}`} aria-hidden />
            <dt className="text-label-2">{label}</dt>
            <dd className="font-semibold tabular-nums">{fmtDuration(sleep[k])}</dd>
          </div>
        ))}
      </dl>
    </section>
  )
}

/** Kleiner Balkenverlauf über 7 Tage; Antippen eines Balkens wählt den Tag */
function Trend({ label, unit, week, days, pick, max, format = (v) => num(v), selected, onSelect, colorOf }) {
  const values = week.map((k) => {
    const v = pick(days[k] || {})
    return v == null ? null : Number(v)
  })
  const top = max ?? Math.max(1, ...values.filter((v) => v != null)) * 1.1
  const last = values[values.length - 1]
  return (
    <div>
      <p className="flex items-baseline justify-between gap-2">
        <span className="text-subhead text-label-2">{label}</span>
        <span className="text-subhead font-semibold tabular-nums">
          {last == null ? '–' : `${format(last)}${unit ? ` ${unit}` : ''}`}
        </span>
      </p>
      <div className="mt-2 flex h-16 items-end gap-1">
        {week.map((k, i) => {
          const v = values[i]
          const date = new Date(`${k}T12:00:00`)
          return (
            <button
              key={k}
              onClick={() => onSelect(date)}
              aria-label={`${fmtDate(date, { weekday: 'long', day: 'numeric', month: 'long' })}: ${v == null ? t('keine Werte') : `${format(v)} ${unit}`}`}
              className="group flex h-full flex-1 items-end"
            >
              <span
                className={`w-full rounded-t ${v == null ? 'bg-fill' : colorOf ? colorOf(v) : 'bg-heat-3'} ${k === selected ? 'opacity-100 outline-2 outline-offset-1 outline-label' : 'opacity-70 group-hover:opacity-100'}`}
                style={{ height: `${v == null ? 6 : Math.max(6, (v / top) * 100)}%` }}
              />
            </button>
          )
        })}
      </div>
    </div>
  )
}

function Footer({ health }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const refresh = async () => {
    setBusy(true)
    setError(null)
    try {
      await syncWhoop()
    } catch (e) {
      // 409: WHOOP verlangt eine neue Verbindung – dann erscheint oben „Neu verbinden“
      setError(e.message === 'http-409' ? t('Bitte WHOOP neu verbinden.') : t('Aktualisieren hat nicht geklappt.'))
    } finally {
      setBusy(false)
    }
  }
  const disconnect = async () => {
    setError(null)
    try {
      await disconnectWhoop()
    } catch {
      setError(t('Trennen hat nicht geklappt.'))
    }
  }
  const last = health.lastSync ? new Date(health.lastSync) : null
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 px-1 text-footnote text-label-2">
      <p>
        {t('Verbunden mit WHOOP')}
        {last && ` · ${t('aktualisiert {time}', { time: last.toLocaleString(locale(), { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) })}`}
        {error && <span className="ml-2 text-danger">{error}</span>}
      </p>
      <div className="flex gap-2">
        <button onClick={refresh} disabled={busy} className="inline-flex h-9 items-center gap-1.5 rounded-full bg-surface px-3.5 font-semibold text-label hover:bg-fill disabled:opacity-50">
          <RefreshCw className={`size-4 ${busy ? 'animate-spin' : ''}`} aria-hidden /> {t('Aktualisieren')}
        </button>
        <HoldButton onConfirm={disconnect} className="inline-flex h-9 items-center rounded-full bg-surface px-3.5 font-semibold text-danger hover:bg-fill">
          <Unplug className="size-4" aria-hidden /> {t('Zum Trennen halten')}
        </HoldButton>
      </div>
    </div>
  )
}
