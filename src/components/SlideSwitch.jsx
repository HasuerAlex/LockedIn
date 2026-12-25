/**
 * Schiebeschalter mit zwei Seiten (z. B. DE | EN): der Knopf gleitet auf die gewählte Seite.
 * Tippen irgendwo auf den Schalter wechselt; Pfeiltasten gehen auch.
 */
export default function SlideSwitch({ label, value, options, onChange }) {
  const right = value === options[1].value
  // zweites Argument: der Schalter selbst (z. B. als Ausgangspunkt für die Kreis-Animation beim Moduswechsel)
  const toggle = (e) => onChange(right ? options[0].value : options[1].value, e.currentTarget)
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
          toggle(e)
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
