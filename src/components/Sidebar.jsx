import { useState } from 'react'
import { LogOut, Moon, Settings, Sun } from 'lucide-react'
import { effectiveTheme } from '../lib/theme'
import { TABS } from './TabBar'
import { GoogleMark } from './AccountBar'
import { LANGS, t } from '../lib/i18n'
import { signIn, signOutUser, syncAvailable } from '../lib/sync'

/** Seitenleiste ab großen Bildschirmen: Marke, Bereiche, unten Einstellungen, Sprache, Konto */
export default function Sidebar({ tab, setTab, user, lang, setLang, theme, setTheme, onOpenSettings }) {
  const dark = effectiveTheme(theme) === 'dark'
  const [busy, setBusy] = useState(false)
  const login = async () => {
    setBusy(true)
    try {
      await signIn()
    } catch {
      /* Fehler zeigt die Kopfzeile */
    } finally {
      setBusy(false)
    }
  }

  return (
    <aside className="fixed inset-y-0 left-0 z-30 hidden w-60 flex-col border-r border-separator bg-bg px-4 pt-7 pb-5 lg:flex">
      <div className="px-1">
        <p className="text-headline font-bold tracking-tight">LockedIn</p>
        <p lang="en" className="mt-1 text-footnote text-label-2">
          Same Days. Different Years.
        </p>
      </div>

      <nav aria-label={t('Bereiche')} className="mt-10">
        <ul role="tablist" aria-orientation="vertical" className="space-y-1">
          {TABS.map((item) => {
            const Icon = item.icon
            const active = tab === item.id
            return (
              <li key={item.id}>
                <button
                  role="tab"
                  aria-selected={active}
                  onClick={() => setTab(item.id)}
                  className={`flex h-11 w-full items-center gap-3 rounded-xl border px-3 text-subhead font-semibold transition-colors ${
                    active ? 'border-separator bg-surface text-label shadow-sm' : 'border-transparent text-label-2 hover:bg-fill/60 hover:text-label'
                  }`}
                >
                  <Icon className="size-[18px] shrink-0" aria-hidden />
                  <span className="flex-1 text-left">{item.label}</span>
                </button>
              </li>
            )
          })}
        </ul>
      </nav>

      <div className="mt-auto space-y-4">
        <button
          onClick={onOpenSettings}
          className="flex h-11 w-full items-center gap-3 rounded-xl px-3 text-subhead font-semibold text-label-2 hover:bg-fill/60 hover:text-label"
        >
          <Settings className="size-[18px]" aria-hidden /> {t('Einstellungen')}
        </button>

        <div className="space-y-3 border-t border-separator px-1 pt-4">
          <div className="flex items-center justify-between gap-2">
            <div role="radiogroup" aria-label={t('Sprache')} className="inline-flex rounded-full border border-separator bg-surface p-0.5">
              {Object.keys(LANGS).map((code) => (
                <button
                  key={code}
                  role="radio"
                  aria-checked={lang === code}
                  aria-label={LANGS[code]}
                  onClick={() => setLang(code)}
                  className={`h-8 rounded-full px-3 text-caption font-bold uppercase ${lang === code ? 'bg-label text-on-label' : 'text-label-2 hover:text-label'}`}
                >
                  {code}
                </button>
              ))}
            </div>
            <button
              onClick={() => setTheme(dark ? 'light' : 'dark')}
              aria-label={dark ? t('Hellen Modus einschalten') : t('Dunklen Modus einschalten')}
              title={dark ? t('Hell') : t('Dunkel')}
              className="ml-auto grid size-9 place-items-center rounded-full text-label-2 hover:bg-fill hover:text-label"
            >
              {dark ? <Sun className="size-[18px]" /> : <Moon className="size-[18px]" />}
            </button>
            {syncAvailable &&
              (user ? (
                <button onClick={() => signOutUser()} aria-label={t('Abmelden')} title={t('Abmelden')} className="grid size-9 place-items-center rounded-full text-label-2 hover:bg-fill hover:text-label">
                  <LogOut className="size-[18px]" />
                </button>
              ) : (
                <button onClick={login} disabled={busy} aria-label={t('Mit Google anmelden')} title={t('Mit Google anmelden')} className="grid size-9 place-items-center rounded-full hover:bg-fill disabled:opacity-50">
                  <GoogleMark />
                </button>
              ))}
          </div>
          <p className="truncate text-caption text-label-2">{user?.email ?? t('Nicht angemeldet')}</p>
        </div>
      </div>
    </aside>
  )
}

/** Kopf jeder Seite: Bereich klein, großer Titel, Untertitel, rechts optional eine Aktion */
export function PageHeader({ eyebrow, title, subtitle, action }) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3 px-1">
      <div className="min-w-0">
        <p className="text-caption font-semibold tracking-[0.14em] text-label-2 uppercase">{eyebrow}</p>
        <h1 className="mt-1 text-title-2 font-bold tracking-tight uppercase sm:text-large-title">{title}</h1>
        {subtitle && <p className="mt-1 text-subhead text-label-2">{subtitle}</p>}
      </div>
      {action}
    </header>
  )
}
