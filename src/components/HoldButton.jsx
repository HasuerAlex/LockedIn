import { useEffect, useRef, useState } from 'react'
import { t } from '../lib/i18n'

/**
 * „Gedrückt halten zum Bestätigen“: Ein Balken füllt den Button, solange man drückt.
 * Lässt man zu früh los, läuft er zurück – so löscht man nichts aus Versehen.
 * Funktioniert mit Maus, Finger und Tastatur (Leertaste/Enter halten).
 */
export default function HoldButton({ onConfirm, children, duration = 900, className = '', fillClassName = 'bg-danger/20', disabled }) {
  const [holding, setHolding] = useState(false)
  const timer = useRef(null)
  const done = useRef(false)
  useEffect(() => () => clearTimeout(timer.current), [])

  const start = () => {
    if (disabled || holding) return
    done.current = false
    setHolding(true)
    timer.current = setTimeout(() => {
      done.current = true
      setHolding(false)
      onConfirm()
    }, duration)
  }
  const stop = () => {
    clearTimeout(timer.current)
    setHolding(false)
  }

  return (
    <button
      type="button"
      disabled={disabled}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture?.(e.pointerId)
        start()
      }}
      onPointerUp={stop}
      onPointerCancel={stop}
      onLostPointerCapture={stop}
      onKeyDown={(e) => {
        if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) {
          e.preventDefault()
          start()
        }
      }}
      onKeyUp={(e) => (e.key === ' ' || e.key === 'Enter') && stop()}
      onClick={(e) => e.preventDefault()}
      onContextMenu={(e) => e.preventDefault()}
      aria-description={t('Gedrückt halten zum Bestätigen')}
      className={`relative overflow-hidden select-none [-webkit-touch-callout:none] ${className}`}
    >
      {/* Füllbalken: hinein linear über die Haltedauer, zurück schnell */}
      <span
        aria-hidden
        className={`absolute inset-y-0 left-0 ${fillClassName}`}
        style={{
          width: holding ? '100%' : '0%',
          transition: holding ? `width ${duration}ms linear` : 'width 300ms cubic-bezier(0.4, 0, 0.2, 1)',
        }}
      />
      <span className="relative inline-flex items-center justify-center gap-2">{children}</span>
    </button>
  )
}
