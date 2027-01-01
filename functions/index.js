/*
 * LockedIn – Cloud Functions für die WHOOP-Anbindung (WHOOP API v2).
 *
 * Adressen (Region europe-west3):
 *   POST /whoop/start       App → Link zur WHOOP-Anmeldung (mit Firebase-ID-Token)
 *   GET  /whoop/callback    WHOOP → nach „Erlauben“; Tokens holen, Daten laden, zurück zur App
 *   POST /whoop/webhook     WHOOP → neue/aktualisierte Daten (Signatur wird geprüft)
 *   POST /whoop/sync        App → jetzt aktualisieren
 *   POST /whoop/disconnect  App → Verbindung trennen, Zugriff widerrufen, WHOOP-Daten löschen
 * Dazu alle 3 Stunden ein Abgleich (Strain und Schritte kommen ohne Webhook).
 *
 * Firestore (nur für den Server, die Regeln sperren Zugriffe aus der App):
 *   whoopTokens/{uid}      { access, refresh, expiresAt, whoopUserId }
 *   whoopUsers/{whoopId}   { uid }
 *   whoopStates/{state}    { uid, origin, at }  (kurzlebig, während der Anmeldung)
 * Für die App: users/{uid}/data/health = { value: { provider, connectedAt, lastSync, days: { 'YYYY-MM-DD': {...} } } }
 *
 * Geheimnisse (Secret Manager): WHOOP_CLIENT_ID, WHOOP_CLIENT_SECRET
 */
import crypto from 'node:crypto'
import { onRequest } from 'firebase-functions/https'
import { onSchedule } from 'firebase-functions/scheduler'
import { defineSecret } from 'firebase-functions/params'
import { setGlobalOptions } from 'firebase-functions/options'
import { logger } from 'firebase-functions'
import { initializeApp } from 'firebase-admin/app'
import { getAuth } from 'firebase-admin/auth'
import { getFirestore } from 'firebase-admin/firestore'
import { buildDays, mergeDays, validSignature } from './whoop-data.js'

const REGION = 'europe-west3'
setGlobalOptions({ region: REGION, maxInstances: 3 })
initializeApp()
const db = getFirestore()

const CLIENT_ID = defineSecret('WHOOP_CLIENT_ID')
const CLIENT_SECRET = defineSecret('WHOOP_CLIENT_SECRET')

const PROJECT = process.env.GCLOUD_PROJECT || 'lockedin-49486'
const BASE_URL = `https://${REGION}-${PROJECT}.cloudfunctions.net/whoop`
const REDIRECT_URI = `${BASE_URL}/callback`
const AUTH_URL = 'https://api.prod.whoop.com/oauth/oauth2/auth'
const TOKEN_URL = 'https://api.prod.whoop.com/oauth/oauth2/token'
const API = 'https://api.prod.whoop.com/developer'
const SCOPES = 'offline read:recovery read:cycles read:sleep read:profile'

// Nur von hier aus darf die App die Anbindung starten (und nur dorthin geht es zurück)
const ORIGINS = ['https://lockedin-official.web.app', 'https://lockedin-official.firebaseapp.com', 'https://lockedin.at', 'https://www.lockedin.at', 'https://hasueralex.github.io', 'http://localhost:5173', 'http://localhost:4173']
const DEFAULT_ORIGIN = 'https://lockedin-official.web.app'

/* ---------- Hilfen ---------- */

const healthRef = (uid) => db.doc(`users/${uid}/data/health`)

async function uidFromRequest(req) {
  const m = /^Bearer (.+)$/.exec(req.get('Authorization') || '')
  if (!m) return null
  try {
    return (await getAuth().verifyIdToken(m[1])).uid
  } catch {
    return null
  }
}

async function tokenRequest(params) {
  const res = await fetch(TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: CLIENT_ID.value(), client_secret: CLIENT_SECRET.value(), ...params }),
  })
  if (!res.ok) throw new Error(`WHOOP-Token: ${res.status} ${await res.text()}`)
  return res.json()
}

const saveTokens = (uid, t, extra = {}) =>
  db.doc(`whoopTokens/${uid}`).set({ access: t.access_token, refresh: t.refresh_token, expiresAt: Date.now() + (t.expires_in || 3600) * 1000, ...extra }, { merge: true })

/** Gültiges Zugriffstoken (erneuert es eine Minute vor Ablauf; WHOOP macht dabei das alte Refresh-Token ungültig) */
class ReconnectNeeded extends Error {}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

/**
 * Gültiges Zugriffstoken. Erneuern darf immer nur einer gleichzeitig: WHOOP macht das alte Refresh-Token
 * beim Erneuern ungültig, und wird ein Refresh-Token doppelt benutzt, sperrt WHOOP die ganze Verbindung.
 * Deshalb eine Sperre in Firestore (refreshUntil); wer sie nicht bekommt, wartet auf das neue Token.
 */
async function accessToken(uid, force = false) {
  const ref = db.doc(`whoopTokens/${uid}`)
  for (let attempt = 0; attempt < 12; attempt++) {
    const claim = await db.runTransaction(async (tx) => {
      const snap = await tx.get(ref)
      if (!snap.exists) throw new ReconnectNeeded('nicht verbunden')
      const tok = snap.data()
      if (!force && tok.expiresAt - 60000 > Date.now()) return { access: tok.access }
      if ((tok.refreshUntil || 0) > Date.now()) return { wait: true }
      tx.update(ref, { refreshUntil: Date.now() + 20000 })
      return { refresh: tok.refresh }
    })
    if (claim.access) return claim.access
    if (claim.wait) {
      force = false // jemand anderes erneuert gerade – danach ist das Token frisch
      await sleep(1000)
      continue
    }
    try {
      const t = await tokenRequest({ grant_type: 'refresh_token', refresh_token: claim.refresh, scope: 'offline' })
      await saveTokens(uid, t, { refreshUntil: 0 })
      return t.access_token
    } catch (e) {
      await ref.update({ refreshUntil: 0 }).catch(() => {})
      // Refresh-Token ungültig (z. B. Zugriff bei WHOOP entzogen): neu verbinden nötig
      if (/invalid_grant|invalid_request|401|400/.test(e.message)) throw new ReconnectNeeded(e.message)
      throw e
    }
  }
  throw new Error('Token-Erneuerung dauert zu lange')
}

async function api(uid, path, retried = false) {
  const res = await fetch(`${API}${path}`, { headers: { Authorization: `Bearer ${await accessToken(uid)}` } })
  // abgelaufen oder von einer anderen Instanz schon ersetzt: einmal mit frischem Token wiederholen
  if (res.status === 401 && !retried) {
    await accessToken(uid, true)
    return api(uid, path, true)
  }
  if (res.status === 401) throw new ReconnectNeeded(`WHOOP ${path}: 401`)
  if (!res.ok) throw new Error(`WHOOP ${path}: ${res.status}`)
  return res.status === 204 ? null : res.json()
}

/** Verbindung als „neu verbinden nötig“ markieren, damit die App das anzeigt */
const markReconnect = (uid) => healthRef(uid).set({ value: { needsReconnect: true } }, { merge: true }).catch(() => {})

/** Alle Einträge einer Sammlung seit `start` (25 pro Seite, höchstens 8 Seiten) */
async function collection(uid, path, start) {
  const out = []
  let next = null
  for (let page = 0; page < 8; page++) {
    const q = new URLSearchParams({ limit: '25', start })
    if (next) q.set('nextToken', next)
    const data = await api(uid, `${path}?${q}`)
    out.push(...(data?.records || []))
    next = data?.next_token
    if (!next) break
  }
  return out
}

/** Letzte `days` Tage von WHOOP holen und in users/{uid}/data/health einmischen */
async function sync(uid, days = 3) {
  const start = new Date(Date.now() - (days + 1) * 86400000).toISOString()
  await accessToken(uid) // einmal vorab erneuern, nicht dreimal gleichzeitig
  const [cycles, recoveries, sleeps] = await Promise.all([
    collection(uid, '/v2/cycle', start),
    collection(uid, '/v2/recovery', start),
    collection(uid, '/v2/activity/sleep', start),
  ])
  const fresh = buildDays({ cycles, recoveries, sleeps })
  await db.runTransaction(async (tx) => {
    const snap = await tx.get(healthRef(uid))
    const old = snap.exists ? snap.data().value || {} : {}
    tx.set(healthRef(uid), {
      value: { ...old, provider: 'whoop', days: mergeDays(old.days, fresh), lastSync: new Date().toISOString(), needsReconnect: false },
      updatedAt: new Date(),
    })
  })
  return Object.keys(fresh).length
}

function cors(req, res) {
  const origin = req.get('Origin')
  if (ORIGINS.includes(origin)) {
    res.set('Access-Control-Allow-Origin', origin)
    res.set('Vary', 'Origin')
    res.set('Access-Control-Allow-Headers', 'Authorization, Content-Type')
    res.set('Access-Control-Allow-Methods', 'POST, OPTIONS')
  }
}

const back = (origin, result) => `${ORIGINS.includes(origin) ? origin : DEFAULT_ORIGIN}${origin?.includes('github.io') ? '/LockedIn/' : '/'}?whoop=${result}#heute`

/* ---------- Adressen ---------- */

export const whoop = onRequest({ secrets: [CLIENT_ID, CLIENT_SECRET], memory: '256MiB', timeoutSeconds: 60 }, async (req, res) => {
  cors(req, res)
  if (req.method === 'OPTIONS') return res.status(204).send('')
  const route = req.path.replace(/\/+$/, '')

  try {
    // App: Anmeldung starten
    if (route === '/start' && req.method === 'POST') {
      const uid = await uidFromRequest(req)
      if (!uid) return res.status(401).json({ error: 'Nicht angemeldet' })
      const state = crypto.randomBytes(16).toString('hex')
      await db.doc(`whoopStates/${state}`).set({ uid, origin: req.body?.origin || null, at: Date.now() })
      const url = `${AUTH_URL}?${new URLSearchParams({ response_type: 'code', client_id: CLIENT_ID.value(), redirect_uri: REDIRECT_URI, scope: SCOPES, state })}`
      return res.json({ url })
    }

    // WHOOP: zurück nach der Anmeldung
    if (route === '/callback' && req.method === 'GET') {
      const { code, state, error } = req.query
      const ref = state ? db.doc(`whoopStates/${state}`) : null
      const st = ref ? await ref.get() : null
      if (!st?.exists) return res.redirect(back(null, 'error'))
      const { uid, origin, at } = st.data()
      await ref.delete()
      if (error || !code || Date.now() - at > 15 * 60000) return res.redirect(back(origin, error === 'access_denied' ? 'denied' : 'error'))

      const t = await tokenRequest({ grant_type: 'authorization_code', code, redirect_uri: REDIRECT_URI })
      await saveTokens(uid, t)
      const profile = await api(uid, '/v2/user/profile/basic')
      const whoopUserId = String(profile.user_id)
      await db.doc(`whoopTokens/${uid}`).set({ whoopUserId }, { merge: true })
      await db.doc(`whoopUsers/${whoopUserId}`).set({ uid })
      // Neu verbinden behält die bisherigen Tageswerte
      const before = await healthRef(uid).get()
      const oldDays = before.exists ? before.data().value?.days || {} : {}
      await healthRef(uid).set({ value: { provider: 'whoop', connectedAt: new Date().toISOString(), days: oldDays, needsReconnect: false }, updatedAt: new Date() })
      await sync(uid, 30)
      return res.redirect(back(origin, 'connected'))
    }

    // WHOOP: Webhook (Signatur prüfen, dann die letzten Tage neu holen)
    if (route === '/webhook' && req.method === 'POST') {
      const ok = validSignature(req.rawBody, req.get('X-WHOOP-Signature-Timestamp'), req.get('X-WHOOP-Signature'), CLIENT_SECRET.value())
      if (!ok) return res.status(401).send('invalid signature')
      const userId = req.body?.user_id
      const link = userId != null ? await db.doc(`whoopUsers/${userId}`).get() : null
      if (link?.exists) {
        try {
          await sync(link.data().uid, 3)
        } catch (e) {
          if (e instanceof ReconnectNeeded) await markReconnect(link.data().uid)
          else throw e
        }
      }
      return res.status(204).send('')
    }

    // App: jetzt aktualisieren
    if (route === '/sync' && req.method === 'POST') {
      const uid = await uidFromRequest(req)
      if (!uid) return res.status(401).json({ error: 'Nicht angemeldet' })
      try {
        const n = await sync(uid, 7)
        return res.json({ ok: true, days: n })
      } catch (e) {
        if (e instanceof ReconnectNeeded) {
          await markReconnect(uid)
          return res.status(409).json({ error: 'reconnect' })
        }
        throw e
      }
    }

    // App: trennen – Zugriff bei WHOOP widerrufen, Tokens und WHOOP-Daten löschen
    if (route === '/disconnect' && req.method === 'POST') {
      const uid = await uidFromRequest(req)
      if (!uid) return res.status(401).json({ error: 'Nicht angemeldet' })
      const tokSnap = await db.doc(`whoopTokens/${uid}`).get()
      if (tokSnap.exists) {
        try {
          await fetch(`${API}/v2/user/access`, { method: 'DELETE', headers: { Authorization: `Bearer ${await accessToken(uid)}` } })
        } catch (e) {
          logger.warn('Widerruf bei WHOOP fehlgeschlagen', e.message)
        }
        const whoopUserId = tokSnap.data().whoopUserId
        if (whoopUserId) await db.doc(`whoopUsers/${whoopUserId}`).delete()
        await tokSnap.ref.delete()
      }
      await healthRef(uid).delete()
      return res.json({ ok: true })
    }

    return res.status(404).send('not found')
  } catch (e) {
    logger.error('WHOOP-Fehler', { route, message: e.message })
    if (route === '/callback') return res.redirect(back(null, 'error'))
    return res.status(500).json({ error: 'WHOOP-Fehler' })
  }
})

// Alle 3 Stunden: Strain und Schritte (dafür gibt es keinen Webhook) und Tokens frisch halten
export const whoopSync = onSchedule({ schedule: 'every 3 hours', secrets: [CLIENT_ID, CLIENT_SECRET], timeoutSeconds: 300 }, async () => {
  const users = await db.collection('whoopTokens').get()
  for (const doc of users.docs) {
    try {
      await sync(doc.id, 2)
    } catch (e) {
      if (e instanceof ReconnectNeeded) await markReconnect(doc.id)
      logger.warn('Abgleich fehlgeschlagen', { uid: doc.id, message: e.message })
    }
  }
  // alte, nie abgeschlossene Anmeldungen aufräumen
  const stale = await db.collection('whoopStates').where('at', '<', Date.now() - 3600000).get()
  await Promise.all(stale.docs.map((d) => d.ref.delete()))
})
