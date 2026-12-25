import { useEffect, useState } from 'react'
import { reducedMotion } from '../lib/motion'

// Zufallszeichen in ähnlicher Breite wie das echte Zeichen, damit nichts übereinanderliegt
const SETS = {
  narrow: 'iljtf1!:;|',
  medium: 'abcdeghknopqsuvxyz023456789#*+=?',
  wide: 'mwMWQ%&',
  upper: 'ABCEFGHKLNPRSTUVXYZ',
}
const NARROW = 'fijlrtI1.,:;!|\''
const widthClass = (c) => (NARROW.includes(c) ? 'narrow' : 'mwMW'.includes(c) ? 'wide' : c >= 'A' && c <= 'Z' ? 'upper' : 'medium')
const pick = (c) => {
  const set = SETS[widthClass(c)]
  return set[Math.floor(Math.random() * set.length)]
}

/**
 * „Text Decode“: Der Text besteht zuerst aus zufälligen Zeichen, die sich von links nach rechts
 * zum richtigen Text zusammensetzen. Jeder Buchstabe behält dabei die Breite seines echten Zeichens,
 * damit nichts springt. Screenreader lesen sofort den echten Text.
 * start: Verzögerung in ms (für eine zweite Zeile, die nach der ersten beginnt)
 */
export default function DecodeText({ text, start = 0, duration = 1100 }) {
  const chars = [...text]
  const [done, setDone] = useState(() => reducedMotion()) // Anzahl fertiger Zeichen, true = alles
  const [, tick] = useState(0)

  useEffect(() => {
    if (done === true) return
    let raf
    let begin = null
    const step = (now) => {
      if (begin === null) begin = now + start
      const p = Math.max(0, (now - begin) / duration)
      if (p >= 1) return setDone(true)
      setDone(Math.floor(p * chars.length))
      tick((n) => n + 1) // neue Zufallszeichen für den Rest
      raf = requestAnimationFrame(step)
    }
    raf = requestAnimationFrame(step)
    return () => cancelAnimationFrame(raf)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text])

  if (done === true) return text
  const resolved = typeof done === 'number' ? done : 0
  return (
    <>
      <span className="sr-only">{text}</span>
      <span aria-hidden>
        {chars.map((c, i) =>
          c === ' ' || i < resolved ? (
            <span key={i}>{c}</span>
          ) : (
            // echtes Zeichen unsichtbar (bestimmt die Breite), Zufallszeichen darüber
            <span key={i} className="relative inline-block">
              <span className="invisible">{c}</span>
              <span className="absolute inset-0 overflow-hidden text-center opacity-70">{pick(c)}</span>
            </span>
          ),
        )}
      </span>
    </>
  )
}
