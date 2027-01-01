import { useEffect, useState } from 'react'
import { CalendarRange, Apple, ListChecks, Fuel, Mountain, HeartPulse } from 'lucide-react'
import { t } from '../lib/i18n'

/**
 * true, solange die Bildschirmtastatur offen ist (Textfeld fokussiert oder sichtbarer Bereich deutlich kleiner).
 * Sonst schiebt das Handy die fixierte Tab-Leiste über die Tastatur – sie „schwebt“ mitten im Bild.
 */
function useKeyboardOpen() {
  const [open, setOpen] = useState(false)
  useEffect(() => {
    const isTyping = () => {
      const el = document.activeElement
      if (!el) return false
      if (el.tagName === 'TEXTAREA' || el.isContentEditable) return true
      return el.tagName === 'INPUT' && !['checkbox', 'radio', 'button', 'submit', 'range', 'color', 'file'].includes(el.type)
    }
    const vv = window.visualViewport
    const update = () => {
      const shrunk = vv ? window.innerHeight - vv.height > 150 : false
      setOpen(isTyping() || shrunk)
    }
    // focusout feuert, bevor das nächste Feld den Fokus hat → kurz warten
    const onFocusOut = () => setTimeout(update, 50)
    document.addEventListener('focusin', update)
    document.addEventListener('focusout', onFocusOut)
    vv?.addEventListener('resize', update)
    return () => {
      document.removeEventListener('focusin', update)
      document.removeEventListener('focusout', onFocusOut)
      vv?.removeEventListener('resize', update)
    }
  }, [])
  return open
}

/**
 * Welches Tab-Symbol gerade seine Animation spielt: { id, n }; n zählt jeden Klick hoch,
 * damit die Animation auch beim erneuten Antippen desselben Tabs wieder abläuft.
 */
export function useTabIconAnim() {
  const [anim, setAnim] = useState({ id: null, n: 0 })
  const play = (id) => setAnim((a) => ({ id, n: a.n + 1 }))
  const iconProps = (id) => (anim.id === id ? { key: `${id}-${anim.n}`, className: `tab-icon tab-anim-${id}` } : { key: id, className: 'tab-icon' })
  return { play, iconProps }
}

/** Füllstand in der Zapfsäule (Fueling-Symbol): steigt beim Anklicken von unten hoch und läuft wieder ab */
export const FuelLevel = () => <rect className="fuel-level" x="3" y="3" width="11" height="18" rx="2" />

export const TABS = [
  { id: 'heute', get label() { return t('Heute') }, icon: HeartPulse },
  { id: 'training', label: 'Training', icon: CalendarRange },
  { id: 'plan', get label() { return t('Saison') }, icon: Mountain },
  { id: 'habits', label: 'Habits', icon: ListChecks },
  { id: 'ernaehrung', get label() { return t('Ernährung') }, icon: Apple },
  { id: 'fueling', label: 'Fueling', icon: Fuel },
]

/**
 * Navigation zwischen den Bereichen.
 * Handy/Tablet: Tab-Leiste unten (wie in iOS-Apps); große Bildschirme: Seitenleiste (Sidebar.jsx).
 */
export default function TabBar({ tab, setTab }) {
  const keyboardOpen = useKeyboardOpen()
  const { play, iconProps } = useTabIconAnim()
  return (
    <>
      {/* unten, bis lg */}
      <nav
        aria-label={t('Bereiche')}
        hidden={keyboardOpen}
        // !m-0: liegt in einem space-y-Container, dessen Abstand die fixierte Leiste sonst nach oben schiebt.
        // Hintergrund reicht weit nach unten: Wenn Safari beim Scrollen seine Leiste ein-/ausblendet
        // oder die Seite unten nachfedert, blitzt darunter kein Seiteninhalt durch.
        className="fixed inset-x-0 bottom-0 z-30 !m-0 border-t border-separator bg-surface pb-[env(safe-area-inset-bottom)] after:absolute after:inset-x-0 after:top-full after:h-[50vh] after:bg-surface lg:hidden"
      >
        <div role="tablist" className="relative mx-auto grid max-w-lg grid-cols-6">
          {/* Markierung gleitet unter den aktiven Tab */}
          <span
            aria-hidden
            className="pointer-events-none absolute top-1.5 bottom-1.5 left-0 w-1/6 px-1.5 transition-[translate] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
            style={{ translate: `${Math.max(0, TABS.findIndex((x) => x.id === tab)) * 100}% 0` }}
          >
            <span className="block h-full rounded-xl bg-fill" />
          </span>
          {TABS.map((t) => {
            const Icon = t.icon
            const active = tab === t.id
            return (
              <button
                key={t.id}
                role="tab"
                aria-selected={active}
                onClick={() => {
                  setTab(t.id)
                  play(t.id)
                }}
                className={`relative flex h-14 flex-col items-center justify-center gap-0.5 text-caption font-semibold ${active ? 'text-label' : 'text-label-2'}`}
              >
                <span className="grid">
                  {(() => {
                    const { key, className } = iconProps(t.id)
                    return (
                      <Icon key={key} className={`size-6 ${className}`} strokeWidth={active ? 2.4 : 1.8} aria-hidden>
                        {t.id === 'fueling' && <FuelLevel />}
                      </Icon>
                    )
                  })()}
                </span>
                {t.label}
              </button>
            )
          })}
        </div>
      </nav>
    </>
  )
}
