/**
 * Button, der während des Wartens zum Ladebalken wird und danach wieder zum Button:
 * Der Hintergrund zieht sich zu einer dünnen Linie zusammen, in der ein Balken läuft; die Beschriftung blendet aus.
 */
export default function ProgressButton({ busy, children, className = '', barClassName = 'bg-label', trackClassName = 'bg-label/20', ...props }) {
  return (
    <button {...props} aria-busy={busy || undefined} disabled={busy || props.disabled} className={`relative isolate ${className}`}>
      <span
        aria-hidden
        className={`absolute inset-x-0 -z-10 overflow-hidden rounded-full transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
          busy ? `top-[calc(50%-3px)] bottom-[calc(50%-3px)] ${trackClassName}` : `top-0 bottom-0 ${barClassName}`
        }`}
      >
        {busy && <span className={`progress-run absolute inset-y-0 left-0 w-2/5 rounded-full ${barClassName}`} />}
      </span>
      <span className={`inline-flex items-center justify-center gap-2.5 transition-opacity duration-200 ${busy ? 'opacity-0' : 'opacity-100'}`}>{children}</span>
    </button>
  )
}
