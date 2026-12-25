import { useCallback, useEffect, useState } from 'react'
import { ACTIVITY_LEVELS, SEXES, bmr, profileComplete } from '../lib/nutrition'
import { Bell, CalendarCheck, Dumbbell, Languages, ListChecks, Moon, Share, Sun, SunMoon, Trash2, X } from 'lucide-react'
import HoldButton from './HoldButton'
import ProgressButton from './ProgressButton'
import { effectiveTheme } from '../lib/theme'
import Toggle from './Toggle'
import { deleteAccount } from '../lib/sync'
import { LANGS, locale, t } from '../lib/i18n'
import {
  disablePush,
  enablePush,
  localDeviceId,
  pushConfigured,
  pushSupport,
  saveReminder,
  showTestNotification,
  useReminders,
} from '../lib/push'

export default function SettingsSheet({ user, profile, setProfile, lang, setLang, theme, setTheme, onClose }) {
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

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 sm:items-center sm:p-4" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="settings-title"
        onClick={(e) => e.stopPropagation()}
        className="max-h-[92dvh] w-full max-w-lg overflow-y-auto rounded-t-3xl bg-bg pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-2xl sm:rounded-3xl"
      >
        <div className="sticky top-0 z-10 grid grid-cols-[1fr_auto_1fr] items-center bg-bg px-2 py-1">
          <span />
          <h2 id="settings-title" className="text-headline font-semibold">
            {t('Einstellungen')}
          </h2>
          <button
            onClick={onClose}
            aria-label={t('Schließen')}
            className="grid size-11 place-items-center justify-self-end rounded-full text-label-2 hover:bg-fill hover:text-label"
          >
            <X className="size-5" />
          </button>
        </div>

        <div className="space-y-6 px-4 pt-2">
          <Display lang={lang} setLang={setLang} theme={theme} setTheme={setTheme} />
          <Profile profile={profile} setProfile={setProfile} loggedIn={Boolean(user)} />
          {user ? <Notifications uid={user.uid} /> : <p className="rounded-2xl bg-surface p-4 text-subhead text-label-2">{t('Melde dich an, um Erinnerungen zu nutzen.')}</p>}
          {user && <DeleteAccount />}
          <p className="pb-2 text-center text-footnote">
            <a href={t('datenschutz/')} className="text-label-2 underline hover:text-label">
              {t('Datenschutzerklärung')}
            </a>
          </p>
        </div>
      </div>
    </div>
  )
}

/** Sprachauswahl: gilt sofort und wird mit dem Konto gespeichert */
/**
 * Schiebeschalter mit zwei Seiten (z. B. DE | EN): der Knopf gleitet auf die gewählte Seite.
 * Tippen irgendwo auf den Schalter wechselt; Pfeiltasten gehen auch.
 */
function SlideSwitch({ label, value, options, onChange }) {
  const right = value === options[1].value
  const toggle = () => onChange(right ? options[0].value : options[1].value)
  return (
    <button
      type="button"
      role="switch"
      aria-checked={right}
      aria-label={`${label}: ${(right ? options[1] : options[0]).name}`}
      onClick={toggle}
      onKeyDown={(e) => {
        if ((e.key === 'ArrowRight' && !right) || (e.key === 'ArrowLeft' && right)) {
          e.preventDefault()
          toggle()
        }
      }}
      className="group relative ml-auto grid h-10 w-32 shrink-0 grid-cols-2 items-center rounded-full bg-fill p-1 outline-none focus-visible:ring-2 focus-visible:ring-label"
    >
      {/* Knopf: beim Drücken länger („squash“), danach wieder rund */}
      <span
        className={`absolute top-1 bottom-1 w-[calc(50%-0.25rem)] rounded-full bg-surface shadow transition-all duration-200 ease-out group-active:w-[calc(50%+0.5rem)] ${
          right ? 'left-1/2 group-active:left-[calc(50%-0.75rem)]' : 'left-1'
        }`}
        aria-hidden
      />
      {options.map((o) => {
        const Icon = o.icon
        const active = o.value === value
        return (
          <span key={o.value} className={`relative z-10 flex items-center justify-center gap-1 text-footnote font-semibold ${active ? 'text-label' : 'text-label-2'}`} aria-hidden>
            {Icon && <Icon className="size-4" />}
            {o.short ?? o.name}
          </span>
        )
      })}
    </button>
  )
}

/** Eine Zeile in den Einstellungen mit Symbol, Text und Schiebeschalter */
function SwitchRow({ icon: Icon, title, hint, children }) {
  return (
    <div className="flex items-center gap-3 rounded-2xl bg-surface px-4 py-2.5">
      <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-fill text-label" aria-hidden>
        <Icon className="size-5" />
      </span>
      <span className="min-w-0">
        <span className="block text-body">{title}</span>
        {hint && <span className="block text-footnote text-label-2">{hint}</span>}
      </span>
      {children}
    </div>
  )
}

/** Sprache und Darstellung als Schiebeschalter */
function Display({ lang, setLang, theme, setTheme }) {
  const current = effectiveTheme(theme)
  return (
    <section aria-labelledby="display-title" className="space-y-2">
      <h3 id="display-title" className="px-4 text-footnote font-semibold text-label-2">
        {t('Sprache und Darstellung')}
      </h3>
      <div className="space-y-2">
        <SwitchRow icon={Languages} title={t('Sprache')}>
          <SlideSwitch
            label={t('Sprache')}
            value={lang}
            onChange={setLang}
            options={[
              { value: 'de', name: LANGS.de, short: 'DE' },
              { value: 'en', name: LANGS.en, short: 'EN' },
            ]}
          />
        </SwitchRow>
        <SwitchRow icon={SunMoon} title={t('Modus')} hint={theme === 'system' ? t('Wie dein Gerät') : null}>
          <SlideSwitch
            label={t('Modus')}
            value={current}
            onChange={setTheme}
            options={[
              { value: 'light', name: t('Hell'), short: '', icon: Sun },
              { value: 'dark', name: t('Dunkel'), short: '', icon: Moon },
            ]}
          />
        </SwitchRow>
      </div>
    </section>
  )
}

function Notifications({ uid }) {
  const [support, setSupport] = useState(null)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState(null)
  const onError = useCallback((e) => setMessage(t('Fehler: {code}', { code: e?.code || e?.message })), [])
  const reminders = useReminders(uid, onError)

  const [permission, setPermission] = useState(() => (typeof Notification !== 'undefined' ? Notification.permission : 'default'))

  useEffect(() => {
    pushSupport().then(setSupport)
    // Berechtigung über die Permissions-API verfolgen (merkt auch spätere Änderungen in den Browser-Einstellungen)
    let status
    navigator.permissions
      ?.query({ name: 'notifications' })
      .then((st) => {
        status = st
        const update = () => setPermission(st.state === 'prompt' ? 'default' : st.state)
        update()
        st.onchange = update
      })
      .catch(() => {})
    return () => {
      if (status) status.onchange = null
    }
  }, [])

  const deviceId = localDeviceId()
  const enabledHere = Boolean(reminders && deviceId && reminders.tokens[deviceId] && permission === 'granted')
  const deviceCount = reminders ? Object.keys(reminders.tokens).length : 0

  const toggleDevice = async () => {
    setBusy(true)
    setMessage(null)
    try {
      if (enabledHere) await disablePush(uid)
      else {
        await enablePush(uid)
        setPermission('granted')
        // Beim ersten Einschalten beide Erinnerungen mit Standardzeit aktivieren
        if (reminders && !reminders.training.enabled && !reminders.habits.enabled && !reminders.weekly.enabled) {
          await saveReminder(uid, 'training', { ...reminders.training, enabled: true })
          await saveReminder(uid, 'habits', { ...reminders.habits, enabled: true })
          await saveReminder(uid, 'weekly', { ...reminders.weekly, enabled: true })
        }
      }
    } catch (e) {
      setMessage(
        e.code === 'denied'
          ? t('Dein Browser blockiert Benachrichtigungen für LockedIn. Erlaub sie in den Browser- oder Systemeinstellungen und versuch es dann noch einmal.')
          : e.code === 'dismissed'
            ? t('Du hast die Anfrage geschlossen. Tippe noch einmal und wähle „Erlauben“.')
            : t('Das hat nicht geklappt ({code}).', { code: e.code || e.message }),
      )
    } finally {
      setBusy(false)
    }
  }

  return (
    <section aria-labelledby="notif-title" className="space-y-2">
      <h3 id="notif-title" className="px-4 text-footnote font-semibold text-label-2">
        {t('Erinnerungen')}
      </h3>

      <div className="overflow-hidden rounded-2xl bg-surface">
        {!pushConfigured ? (
          <p className="p-4 text-subhead text-label-2">{t('Für Push-Benachrichtigungen fehlt noch die Einrichtung in Firebase.')}</p>
        ) : support === 'ios-install' ? (
          <div className="flex gap-3 p-4 text-subhead">
            <Share className="mt-0.5 size-5 shrink-0 text-label-2" aria-hidden />
            <p>
              {t('Am iPhone gehen Benachrichtigungen nur, wenn LockedIn als App installiert ist: in Safari auf')} <b>{t('Teilen')}</b>{t(' tippen, dann')}{' '}
              <b>{t('„Zum Home-Bildschirm“')}</b>. {t('Danach LockedIn über das neue Symbol öffnen.')}
            </p>
          </div>
        ) : support === 'unsupported' ? (
          <p className="p-4 text-subhead text-label-2">{t('Dieser Browser unterstützt keine Push-Benachrichtigungen.')}</p>
        ) : (
          <>
            <Row
              icon={Bell}
              title={t('Auf diesem Gerät')}
              subtitle={
                enabledHere
                  ? `${t('Aktiv')}${deviceCount > 1 ? ` · ${t('insgesamt {n} Geräte', { n: deviceCount })}` : ''}`
                  : deviceCount > 0
                    ? `${t('Aus')} · ${deviceCount === 1 ? t('aktiv auf 1 anderem Gerät') : t('aktiv auf {n} anderen Geräten', { n: deviceCount })}`
                    : t('Aus')
              }
            >
              <Switch label={t('Benachrichtigungen auf diesem Gerät')} checked={enabledHere} disabled={busy || support === null || !reminders} onChange={toggleDevice} />
            </Row>

            {reminders && deviceCount > 0 && (
              <>
                <ReminderRow
                  icon={Dumbbell}
                  title={t('Training')}
                  subtitle={t('Die Einheiten des Tages, nur an Trainingstagen')}
                  value={reminders.training}
                  onChange={(v) => saveReminder(uid, 'training', v).catch(onError)}
                />
                <ReminderRow
                  icon={ListChecks}
                  title="Habits"
                  subtitle={t('Kommt nur, wenn abends noch etwas offen ist')}
                  value={reminders.habits}
                  onChange={(v) => saveReminder(uid, 'habits', v).catch(onError)}
                />
                <ReminderRow
                  icon={CalendarCheck}
                  title={t('Wochenrückblick')}
                  subtitle={t('Sonntags mit Stunden, Quote und Vergleich zur Vorwoche')}
                  value={reminders.weekly}
                  onChange={(v) => saveReminder(uid, 'weekly', v).catch(onError)}
                />
              </>
            )}
          </>
        )}
      </div>

      {message && (
        <p role="alert" className="px-4 text-footnote text-label-2">
          {message}
        </p>
      )}

      {enabledHere && (
        <button
          onClick={() =>
            showTestNotification().catch(() =>
              setMessage(t('Dein Gerät hat die Test-Benachrichtigung nicht angezeigt. Schau in den Systemeinstellungen nach, ob LockedIn Benachrichtigungen schicken darf.')),
            )
          }
          className="h-11 w-full rounded-2xl bg-surface text-body font-semibold hover:bg-fill"
        >
          {t('Test-Benachrichtigung zeigen')}
        </button>
      )}

      {pushConfigured && support === 'ok' && (
        <p className="px-4 text-footnote text-label-2">
          {t('Erinnerungen kommen auf allen Geräten, auf denen du sie eingeschaltet hast. Sie können ein paar Minuten nach der eingestellten Uhrzeit eintreffen.')}
        </p>
      )}
    </section>
  )
}

function Row({ icon: Icon, title, subtitle, children, extra }) {
  return (
    <div className="border-separator px-4 py-2.5 [&:not(:first-child)]:border-t">
      <div className="flex items-center gap-3">
        <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-fill text-label" aria-hidden>
          <Icon className="size-5" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-body">{title}</p>
          {subtitle && <p className="text-footnote text-label-2">{subtitle}</p>}
        </div>
        {children}
      </div>
      {extra && <div className="mt-2 pl-12">{extra}</div>}
    </div>
  )
}

function ReminderRow({ icon, title, subtitle, value, onChange }) {
  return (
    <Row
      icon={icon}
      title={title}
      subtitle={subtitle}
      extra={
        value.enabled && (
          <label className="flex items-center justify-between gap-3 text-subhead text-label-2">
            {t('Uhrzeit')}
            <input
              type="time"
              value={value.time}
              onChange={(e) => e.target.value && onChange({ ...value, time: e.target.value })}
              className="h-9 rounded-lg bg-fill px-2 text-body text-label tabular-nums outline-none focus:ring-2 focus:ring-label"
            />
          </label>
        )
      }
    >
      <Switch label={t('{name}-Erinnerung', { name: title })} checked={value.enabled} onChange={() => onChange({ ...value, enabled: !value.enabled })} />
    </Row>
  )
}

function Switch({ label, checked, disabled, onChange }) {
  return <Toggle label={label} checked={checked} disabled={disabled} onChange={() => onChange()} />
}

function Profile({ profile, setProfile, loggedIn }) {
  const p = profile ?? {}
  // Zahlen erst beim Verlassen des Felds speichern (spart Schreibvorgänge)
  const [draft, setDraft] = useState({ weight: p.weight ?? '', height: p.height ?? '', age: p.age ?? '' })
  useEffect(() => setDraft({ weight: p.weight ?? '', height: p.height ?? '', age: p.age ?? '' }), [p.weight, p.height, p.age])
  const commit = (key) => {
    const v = Number(String(draft[key]).replace(',', '.'))
    const value = v > 0 ? Math.round(v * 10) / 10 : null
    if (value !== (p[key] ?? null)) setProfile({ ...p, [key]: value })
  }
  const field = 'h-11 w-24 rounded-xl border border-separator bg-bg px-3 text-right text-body text-label tabular-nums outline-none focus:border-label'
  const row = 'flex items-center justify-between gap-3 border-separator px-4 py-2 [&:not(:first-child)]:border-t'

  const Num = ({ k, label, unit, max }) => (
    <label className={row}>
      <span className="text-body">{label}</span>
      <span className="flex items-center gap-2 text-subhead text-label-2">
        <input
          inputMode="decimal"
          value={draft[k]}
          onChange={(e) => setDraft({ ...draft, [k]: e.target.value.replace(/[^\d.,]/g, '').slice(0, 5) })}
          onBlur={() => commit(k)}
          onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
          aria-label={t('{label} in {unit}', { label, unit })}
          placeholder="–"
          max={max}
          className={field}
        />
        <span className="w-10">{unit}</span>
      </span>
    </label>
  )

  const Segments = ({ k, options, label }) => (
    <div className={row}>
      <span className="text-body">{label}</span>
      <div role="radiogroup" aria-label={label} className="flex gap-1 rounded-xl bg-fill p-1">
        {Object.entries(options).map(([key, o]) => {
          const active = (p[k] ?? (k === 'activity' ? 'low' : 'x')) === key
          return (
            <button
              key={key}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => setProfile({ ...p, [k]: key })}
              title={o.hint}
              className={`h-9 rounded-lg px-2.5 text-footnote font-semibold ${active ? 'bg-surface text-label shadow-sm' : 'text-label-2 hover:text-label'}`}
            >
              {o.label ?? o}
            </button>
          )
        })}
      </div>
    </div>
  )

  return (
    <section aria-labelledby="profile-title" className="space-y-2">
      <h3 id="profile-title" className="px-4 text-footnote font-semibold text-label-2">
        {t('Profil')}
      </h3>
      <div className="overflow-hidden rounded-2xl bg-surface">
        {Num({ k: 'weight', label: t('Gewicht'), unit: 'kg' })}
        {Num({ k: 'height', label: t('Größe'), unit: 'cm' })}
        {Num({ k: 'age', label: t('Alter'), unit: t('Jahre') })}
        {Segments({ k: 'sex', options: { m: t('M'), f: t('W'), x: '–' }, label: t('Geschlecht') })}
        {Segments({ k: 'activity', options: ACTIVITY_LEVELS, label: t('Alltag') })}
      </div>
      <p className="px-4 text-footnote text-label-2">
        {profileComplete(p)
          ? t('Grundumsatz ≈ {kcal} kcal. Dazu kommen Alltag und Training.', { kcal: Math.round(bmr(p)).toLocaleString(locale()) })
          : t('Für Kalorienziel und Verpflegungsplan im Bereich Ernährung.')}
        {SEXES[p.sex] && p.sex === 'x' && ` ${t('Ohne Angabe zum Geschlecht wird ein Mittelwert verwendet.')}`}
        {!loggedIn && ` ${t('Ohne Anmeldung wird nichts gespeichert.')}`}
      </p>
    </section>
  )
}

/** Konto löschen: zweistufig, mit Bestätigung durch Eintippen */
function DeleteAccount() {
  const [open, setOpen] = useState(false)
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const word = t('LÖSCHEN')
  const ok = text.trim().toUpperCase() === word

  const run = async () => {
    setBusy(true)
    setError(null)
    try {
      await deleteAccount()
    } catch (e) {
      setBusy(false)
      setError(
        e?.code === 'auth/popup-closed-by-user' || e?.code === 'auth/cancelled-popup-request'
          ? t('Abgebrochen. Zum Löschen musst du dich kurz bei Google bestätigen.')
          : e?.code === 'auth/popup-blocked'
            ? t('Das Google-Fenster wurde blockiert. Erlaube Pop-ups für diese Seite und versuch es nochmal.')
            : t('Löschen hat nicht geklappt. Prüf deine Internetverbindung und versuch es nochmal.'),
      )
    }
  }

  return (
    <section aria-labelledby="delete-title" className="rounded-2xl bg-surface p-4">
      <h3 id="delete-title" className="flex items-center gap-2 text-headline font-semibold">
        <Trash2 className="size-5" aria-hidden />
        {t('Konto löschen')}
      </h3>
      {!open ? (
        <>
          <p className="mt-1 text-subhead text-label-2">{t('Löscht dein Konto und alle Daten in LockedIn endgültig.')}</p>
          <button onClick={() => setOpen(true)} className="mt-3 h-11 rounded-full bg-fill px-4 text-subhead font-semibold text-danger hover:opacity-85">
            {t('Konto löschen …')}
          </button>
        </>
      ) : (
        <form
          onSubmit={(e) => e.preventDefault()} // gelöscht wird nur durch Gedrückthalten, nicht per Enter
          className="mt-1 space-y-3"
        >
          <p className="text-subhead">
            {t('Alle Trainings, Habits, Mahlzeiten, Notizen, Einstellungen und Erinnerungen werden gelöscht. Das lässt sich nicht rückgängig machen.')}
          </p>
          <label className="block text-subhead">
            <span className="text-label-2">{t('Zum Bestätigen „{word}“ eintippen', { word })}</span>
            <input
              value={text}
              onChange={(e) => setText(e.target.value)}
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
              className="mt-1 h-11 w-full rounded-xl bg-fill px-3 text-body outline-none focus-visible:ring-2 focus-visible:ring-label"
            />
          </label>
          {error && (
            <p role="alert" className="text-subhead text-danger">
              {error}
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            {busy ? (
              <ProgressButton type="button" busy className="h-11 w-48 rounded-full px-4 text-subhead font-semibold text-white" barClassName="bg-danger" trackClassName="bg-danger/20">
                {t('Endgültig löschen')}
              </ProgressButton>
            ) : (
              <HoldButton
                disabled={!ok}
                onConfirm={run}
                fillClassName="bg-black/25"
                className="h-11 w-48 rounded-full bg-danger px-4 text-subhead font-semibold text-white disabled:opacity-40"
              >
                {t('Zum Löschen halten')}
              </HoldButton>
            )}
            <button
              type="button"
              onClick={() => {
                setOpen(false)
                setText('')
                setError(null)
              }}
              className="h-11 rounded-full px-4 text-subhead font-semibold text-label-2 hover:bg-fill hover:text-label"
            >
              {t('Abbrechen')}
            </button>
          </div>
        </form>
      )}
    </section>
  )
}
