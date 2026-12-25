import { useState } from 'react'
import { CalendarRange, Fuel, ListChecks, Apple, Moon, Sun } from 'lucide-react'
import { effectiveTheme } from '../lib/theme'
import ProgressButton from './ProgressButton'
import SlideSwitch from './SlideSwitch'
import DecodeText from './DecodeText'
import { signIn } from '../lib/sync'
import { LANGS, t } from '../lib/i18n'
import { GoogleMark, loginErrorText } from './AccountBar'

/** Startseite für alle, die nicht angemeldet sind: Slogan, kurze Erklärung, Anmeldung */
export default function Landing({ lang, setLang, theme, setTheme, onGuest }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)

  const login = async () => {
    setBusy(true)
    setError(null)
    try {
      await signIn()
    } catch (e) {
      setError(e?.code || t('unbekannt'))
    } finally {
      setBusy(false)
    }
  }

  const features = [
    [CalendarRange, t('Training'), t('Wochenplan, wiederkehrende Einheiten und der Countdown bis zum Rennen')],
    [ListChecks, 'Habits', t('Tägliche Routinen mit Serien und einem Verlauf über Monate und Jahre')],
    [Apple, t('Ernährung'), t('Kalorien und Makros mit einer Datenbank aus über 7.000 Lebensmitteln')],
    [Fuel, 'Fueling', t('Kohlenhydrate, Trinken und Natrium für lange Einheiten, Stunde für Stunde')],
  ]

  return (
    <div className="flex min-h-dvh flex-col px-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:px-6 lg:pt-6">
      <header className="mx-auto flex w-full max-w-6xl items-center justify-between gap-3">
        <p className="text-title-3 font-bold tracking-tight">LockedIn</p>
        <div className="flex items-center gap-2">
        <SlideSwitch
          label={t('Modus')}
          value={effectiveTheme(theme)}
          onChange={setTheme}
          options={[
            { value: 'light', name: t('Hell'), short: '', icon: Sun },
            { value: 'dark', name: t('Dunkel'), short: '', icon: Moon },
          ]}
        />
        <SlideSwitch
          label={t('Sprache')}
          value={lang}
          onChange={setLang}
          options={[
            { value: 'de', name: LANGS.de, short: 'DE' },
            { value: 'en', name: LANGS.en, short: 'EN' },
          ]}
        />
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col justify-center py-12 sm:py-16">
        {/* Der Slogan bleibt in jeder Sprache englisch */}
        <h1 lang="en" className="text-[clamp(2.75rem,9vw,6rem)] leading-[1.02] font-bold tracking-tight text-balance">
          <DecodeText text="Same Days." />
          <br />
          <span className="text-label-2">
            <DecodeText text="Different Years." start={350} />
          </span>
        </h1>
        <p className="mt-5 max-w-xl text-body text-label-2 sm:text-title-3">
          {t('Training, Habits und Ernährung für deine Wettkampfvorbereitung. Jeden Tag dasselbe tun, und nach einem Jahr ist der Unterschied sichtbar.')}
        </p>

        <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center">
          <ProgressButton
            data-magnetic
            onClick={login}
            busy={busy}
            className="inline-flex h-12 items-center justify-center rounded-full px-6 text-headline font-semibold text-on-label hover:opacity-85"
          >
            <span className="grid size-6 place-items-center rounded-full bg-white">
              <GoogleMark />
            </span>
            {t('Mit Google anmelden')}
          </ProgressButton>
          <button onClick={onGuest} className="h-12 rounded-full px-5 text-subhead font-semibold text-label-2 hover:bg-fill hover:text-label">
            {t('Erst ohne Anmeldung ansehen')}
          </button>
        </div>
        {error && (
          <p role="alert" className="mt-3 max-w-xl rounded-2xl bg-surface p-4 text-subhead">
            <span className="font-semibold">{t('Anmeldung fehlgeschlagen.')}</span> {loginErrorText(error)}
          </p>
        )}

        <ul className="mt-14 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {features.map(([Icon, title, text]) => (
            <li key={title} className="rounded-3xl bg-surface p-5">
              <Icon className="size-6" aria-hidden />
              <p className="mt-3 text-headline font-semibold">{title}</p>
              <p className="mt-0.5 text-subhead text-label-2">{text}</p>
            </li>
          ))}
        </ul>
        <p className="mt-10 text-footnote">
          <a href={t('datenschutz/')} className="text-label-2 underline hover:text-label">
            {t('Datenschutzerklärung')}
          </a>
        </p>
      </main>
    </div>
  )
}
