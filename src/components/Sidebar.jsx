import { useState } from 'react'
import { LogOut, Settings } from 'lucide-react'
import { FuelLevel, TABS, useTabIconAnim } from './TabBar'
import { GoogleMark } from './AccountBar'
import { t } from '../lib/i18n'
import { signIn, signOutUser, syncAvailable } from '../lib/sync'

/** Seitenleiste ab großen Bildschirmen: Marke, Bereiche, unten Einstellungen und Konto */
export default function Sidebar({ tab, setTab, user, onOpenSettings }) {
  const { play, iconProps } = useTabIconAnim()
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
        <ul role="tablist" aria-orientation="vertical" className="relative space-y-1">
          {/* Markierung gleitet zum aktiven Bereich (44 px Zeile + 4 px Abstand) */}
          <li
            aria-hidden
            className="pointer-events-none absolute inset-x-0 top-0 h-11 rounded-xl border border-separator bg-surface shadow-sm transition-[translate] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
            style={{ translate: `0 ${Math.max(0, TABS.findIndex((x) => x.id === tab)) * 48}px` }}
          />
          {TABS.map((item) => {
            const Icon = item.icon
            const active = tab === item.id
            return (
              <li key={item.id}>
                <button
                  role="tab"
                  aria-selected={active}
                  onClick={() => {
                    setTab(item.id)
                    play(item.id)
                  }}
                  className={`relative flex h-11 w-full items-center gap-3 rounded-xl px-3 text-subhead font-semibold ${
                    active ? 'text-label' : 'text-label-2 hover:bg-fill/60 hover:text-label'
                  }`}
                >
                  {(() => {
                    const { key, className } = iconProps(item.id)
                    return (
                      <Icon key={key} className={`size-[18px] shrink-0 ${className}`} aria-hidden>
                        {item.id === 'fueling' && <FuelLevel />}
                      </Icon>
                    )
                  })()}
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
            <p className="min-w-0 truncate text-caption text-label-2">{user?.email ?? t('Nicht angemeldet')}</p>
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
