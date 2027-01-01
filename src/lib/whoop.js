import { idToken } from './sync'

/*
 * WHOOP-Anbindung über die eigenen Cloud Functions (functions/index.js).
 * Die Daten selbst liegen danach in users/{uid}/data/health und kommen über die normale Synchronisierung.
 */
const BASE = 'https://europe-west3-lockedin-49486.cloudfunctions.net/whoop'

async function call(path, body) {
  const token = await idToken()
  if (!token) throw new Error('signed-out')
  const res = await fetch(`${BASE}${path}`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body ?? {}),
  })
  if (!res.ok) throw new Error(`http-${res.status}`)
  return res.json()
}

/** Zur WHOOP-Anmeldung weiterleiten; WHOOP schickt danach zurück in die App (?whoop=connected) */
export async function connectWhoop() {
  const { url } = await call('/start', { origin: window.location.origin })
  window.location.assign(url)
}
export const syncWhoop = () => call('/sync')
export const disconnectWhoop = () => call('/disconnect')
