/**
 * Ein/Aus-Schalter wie am iPhone. Beim Drücken zieht sich der Knopf in die Länge
 * („squash“) und wird beim Loslassen wieder rund; die Kante zur Mitte hin bleibt dabei stehen.
 */
export default function Toggle({ checked, onChange, label, disabled }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`group relative h-[31px] w-[51px] shrink-0 rounded-full transition-colors disabled:opacity-40 ${checked ? 'bg-label' : 'bg-fill ring-1 ring-separator'}`}
    >
      <span
        className={`absolute top-0.5 h-[27px] w-[27px] rounded-full bg-surface shadow transition-all duration-200 ease-out group-enabled:group-active:w-[34px] ${
          checked ? 'left-[22px] group-enabled:group-active:left-[15px]' : 'left-0.5'
        }`}
        aria-hidden
      />
    </button>
  )
}
