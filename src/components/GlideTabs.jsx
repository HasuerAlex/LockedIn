import { useLayoutEffect, useRef, useState } from 'react'

/**
 * Segment-Auswahl mit gleitender Pill: Die vordere Kante bewegt sich zuerst, die hintere zieht nach.
 * options: [{ key, label, icon? }]
 */
export default function GlideTabs({ label, options, value, onChange }) {
  const wrap = useRef(null)
  const refs = useRef({})
  const [box, setBox] = useState(null) // { left, right, dir }
  const prev = useRef(value)
  const keys = options.map((o) => o.key).join('|')

  useLayoutEffect(() => {
    const measure = () => {
      const el = refs.current[value]
      const w = wrap.current
      if (!el || !w) return
      const list = keys.split('|')
      const dir = list.indexOf(value) >= list.indexOf(prev.current) ? 'right' : 'left'
      prev.current = value
      const next = { left: el.offsetLeft, right: w.clientWidth - el.offsetLeft - el.offsetWidth, dir }
      setBox((b) => (b && b.left === next.left && b.right === next.right ? b : next))
    }
    measure()
    window.addEventListener('resize', measure)
    return () => window.removeEventListener('resize', measure)
  }, [value, keys])

  const fast = 'cubic-bezier(0.22, 1, 0.36, 1)'
  // nach rechts: rechte Kante zuerst, linke folgt – nach links umgekehrt
  const transition =
    box?.dir === 'left' ? `left 260ms ${fast}, right 260ms ${fast} 90ms` : `right 260ms ${fast}, left 260ms ${fast} 90ms`

  return (
    <div ref={wrap} role="radiogroup" aria-label={label} className="relative inline-flex gap-1 rounded-2xl bg-fill p-1">
      {box && <span aria-hidden className="absolute top-1 bottom-1 rounded-xl bg-surface shadow-sm" style={{ left: box.left, right: box.right, transition }} />}
      {options.map(({ key, label: text, icon: Icon }) => (
        <button
          key={key}
          ref={(el) => (refs.current[key] = el)}
          role="radio"
          aria-checked={value === key}
          onClick={() => onChange(key)}
          className={`relative inline-flex h-9 items-center gap-1.5 rounded-xl px-3 text-footnote font-semibold ${value === key ? 'text-label' : 'text-label-2 hover:text-label'}`}
        >
          {Icon && <Icon className="size-4" aria-hidden />}
          {text}
        </button>
      ))}
    </div>
  )
}
