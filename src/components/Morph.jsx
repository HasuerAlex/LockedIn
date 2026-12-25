/** Zwei Symbole an derselben Stelle: beim Wechsel verwandelt sich eins ins andere (drehen, skalieren, überblenden) */
export default function Morph({ on, from: From, to: To, className = 'size-5' }) {
  return (
    <span className="morph" aria-hidden>
      <From className={className} data-on={String(!on)} />
      <To className={className} data-on={String(on)} />
    </span>
  )
}
