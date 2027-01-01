# LockedIn

LockedIn ist ein Trainingsplan mit Habit-Tracker und Ernährungsteil, gebaut für die Vorbereitung auf Triathlon, Lauf- oder Radrennen. Live läuft die App auf **https://lockedin-official.web.app**; eine zweite Kopie liegt auf https://hasueralex.github.io/LockedIn/.

Technik: React 19, Tailwind CSS 4, Lucide-Icons und Vite. Daten speichert die App erst nach einer Google-Anmeldung, und zwar in Firebase Firestore. Wer nicht angemeldet ist, sieht eine leere App, die nichts behält.

```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # fertige Seite in dist/
```

## Was wo liegt

| Datei | Inhalt |
| --- | --- |
| `src/App.jsx` | Tabs (Training, Plan, Habits, Ernährung, Fueling), Wochenwahl, Widerrufen |
| `src/components/Landing.jsx` | Startseite vor der Anmeldung mit dem Slogan „Same Days. Different Years.“ |
| `src/components/YearAgo.jsx` | Karte „Heute vor einem Jahr“: derselbe Tag im Vorjahr neben heute (erscheint nur, wenn es von damals Einträge gibt) |
| `src/components/PlanTab.jsx` | Tab „Saison“: Überblick bis zum Ziel mit Phasen, Belastung, leichten Wochen, Tests und Trainingszonen |
| `src/lib/trainingPlan.js` | Wochen bis zum Ziel (Phasen, 3:1-Belastung, Tests alle 6 Wochen) und Trainingszonen |
| `src/components/TimeWheel.jsx` | Drehrad für Zeiten (Minuten, Sekunden) |
| `src/components/GoalBanner.jsx` | Hauptziel mit Wettkampfart, Countdown und Rennstrecke als Fortschritt |
| `src/components/WeeklyPlan.jsx` | Wochenplan, wiederkehrende Einheiten, Sterne und Notizen pro Tag |
| `src/components/HabitTracker.jsx`, `HabitHistory.jsx` | Habits mit Serien; Verlauf als Kalender und Quote pro Woche oder Monat |
| `src/components/WeekSummary.jsx` | Wochenrückblick ab Sonntag |
| `src/components/FoodTracker.jsx` | Mahlzeiten, Lebensmittelsuche, Tagesziel, Verpflegung fürs Training |
| `src/components/SettingsSheet.jsx` | Profil (Gewicht, Größe, Alter) und Push-Erinnerungen |
| `src/lib/sync.js` | Google-Anmeldung und Abgleich mit Firestore |
| `src/lib/nutrition.js`, `week.js` | Rechenlogik für Kalorien, Verpflegung und Wochenzahlen |
| `scripts/send-reminders.mjs` | Verschickt fällige Push-Erinnerungen |

## Sprachen

Die App gibt es auf Deutsch und Englisch. Beim ersten Öffnen gilt die Sprache des Geräts (Deutsch bei deutschem Gerät, sonst Englisch); im Zahnrad-Menü lässt sie sich umstellen. Die Wahl wird mit dem Konto gespeichert (`users/{uid}/data/language`) und gilt dann auf allen Geräten, auch für die Push-Erinnerungen (`reminders/{uid}.lang`).

Die deutschen Texte im Code sind zugleich die Schlüssel: `t('Speichern')` liefert auf Englisch den Eintrag aus `src/lib/i18n-en.js`, fehlt er, bleibt der deutsche Text stehen. Eine weitere Sprache braucht nur eine weitere solche Datei und einen Eintrag in `LANGS` in `src/lib/i18n.js`. Die Namen in der Lebensmittel-Datenbank bleiben deutsch; häufige englische Suchwörter (banana, oats, chicken …) werden auf die deutschen Namen umgeleitet.

## Firebase

Jede Person liest und schreibt nur ihre eigenen Dokumente: `users/{uid}/data/{schlüssel}` für App-Daten und `reminders/{uid}` für Erinnerungen samt Geräten. Die Regeln dazu stehen in `firestore.rules`; der Deploy-Workflow veröffentlicht sie bei jedem Push mit.

Ein neues Projekt richtest du so ein: In der Firebase-Konsole ein Projekt anlegen, unter Authentication die Google-Anmeldung einschalten und die eigene Domain bei den autorisierten Domains eintragen, dann unter „Datenbanken und Speicher“ eine Firestore-Datenbank im Produktionsmodus erstellen (wir nutzen `europe-west3`). Das `firebaseConfig`-Objekt der Web-App gehört nach `src/lib/firebase-config.js`. Diese Werte sind öffentlich; geschützt sind die Daten allein durch die Regeln.

Zum Testen ohne echte Cloud gibt es den Emulator: `VITE_FIREBASE_EMULATOR=1 npm run dev`, während Auth- und Firestore-Emulator laufen.

## Push-Erinnerungen

Im Zahnrad-Menü schaltet man Benachrichtigungen pro Gerät ein und wählt Uhrzeiten für Training, Habits und den Wochenrückblick am Sonntag. GitHub Actions startet alle 15 Minuten `scripts/send-reminders.mjs` (`.github/workflows/reminders.yml`), das fällige Einträge über Firebase Cloud Messaging verschickt. GitHub hält sich dabei nicht minutengenau an den Plan, Erinnerungen kommen deshalb oft ein paar Minuten zu spät.

Am iPhone klappt das nur, wenn LockedIn über „Teilen“ und „Zum Home-Bildschirm“ installiert ist (ab iOS 16.4). Der öffentliche Web-Push-Schlüssel steht als `vapidKey` in `src/lib/firebase-config.js`.

## Lebensmittel-Datenbank

Die Suche liest `public/foods-de.json`: rund 7.150 Lebensmittel mit Werten pro 100 g, die erst beim Öffnen der Suche geladen werden. Die Daten stammen aus dem **Bundeslebensmittelschlüssel (BLS) 4.0** des Max Rubner-Instituts (CC BY 4.0) und weiteren offenen Tabellen (CoFID, USDA, Livsmedelsverket), zusammengestellt im npm-Paket `@thereforejs/foods` 0.0.3. Das ist keine offizielle Veröffentlichung des Instituts. Die kcal hat LockedIn selbst aus den Nährstoffen berechnet, nach EU-Verordnung 1169/2011; die Werte sind nur stichprobenartig geprüft.

Dazu kommt `public/foods-extra.json` mit 58 Ergänzungen, erzeugt von `node scripts/build-food-extras.mjs`. Österreichische Namen wie Semmel, Topfen, Schlagobers, Paradeiser oder Stelze tragen die Werte des passenden BLS-Eintrags. Proteinpulver, Proteinriegel, Energydrinks und Sportgetränk stammen aus USDA FoodData Central (über das Paket `tempo-food-db`). Kaspressknödel, Marillenknödel, Topfenknödel, Eiernockerl und Liptauer gibt es im BLS nicht; das Skript rechnet sie aus BLS-Zutaten nach einem typischen Rezept aus, und die App kennzeichnet sie als geschätzt. Markenprodukte wie Manner Schnitten oder Almdudler fehlen bewusst, weil ihre Werte nur auf der Packung stehen.

## Plan

Der Tab „Saison“ (zwischen Training und Habits) erstellt keine Einheiten. Er zeigt bis zum Ziel aus dem Trainings-Tab die Phasen (Grundlage, Aufbau, Spitze, Tapering), die Belastung pro Woche im Vergleich zur stärksten Woche, die leichten Wochen (jede 4.) und alle 6 Wochen eine Testwoche (FTP-Test und 5-km-Testlauf). Aus FTP, 5- oder 10-km-Zeit (Drehrad) und Schwimmtempo pro 100 m berechnet er die Trainingszonen. Der Stand liegt synchronisiert unter `trainingPlan.settings`. In jeder Testwoche trägt die App die Tests automatisch ein (abschaltbar): Der FTP-Test ersetzt die letzte Radeinheit unter 2 Stunden (sonst die letzte lange), der 5-km-Test die letzte lockere Laufeinheit unter 1,5 Stunden; fehlt eine passende Einheit, kommt der Test am Samstag bzw. Sonntag dazu. Eingetragen wird erst, wenn alle Daten aus der Cloud geladen sind, und pro Woche nur einmal (`trainingPlan.tests`). Ist der FTP-Test abgehakt, gibt man die Ø-Watt der 20 Minuten ein, und 95 % davon landen als neue FTP im Saison-Tab. Die Testwochen zählen ab der Woche des Zielstarts und verschieben sich daher nicht. Einheiten aus der früheren Version mit automatischem Plan lassen sich dort mit „Alten Plan entfernen“ löschen; dabei kommen damals ausgeblendete eigene Einheiten zurück.

## Fueling-Rechner

Der Tab „Fueling“ (`src/components/FuelingCalculator.jsx`, Rechenlogik in `src/lib/fueling.js`) plant Kohlenhydrate, Flüssigkeit und Natrium für eine Einheit oder ein Rennen. Dauer und Intensität kommen aus der Trainingseinheit; steht am selben Tag eine weitere Ausdauereinheit, rechnet er mit mehr Kohlenhydraten. Unter „Meine Produkte“ trägst du ein, was du dabeihast (Name, Art, Kohlenhydrate, Anzahl); der Einnahmeplan legt für jedes ganze Stück und jede Flasche eine Uhrzeit fest und sagt, ob etwas fehlt oder übrig bleibt. Er orientiert sich am Ablauf des Nduranz Fueling Calculator (Art, Intensität, Temperatur, Gewicht, Dauer), rechnet aber mit eigenen Richtwerten und dem genauen Gewicht aus dem Profil. Dazu kommen Darm-Training als Obergrenze (60, 90 oder 120 g/h), salziger Schweiß, Koffein für Wettkämpfe, sowie Empfehlungen für davor und danach. Produkte (`items`) und Einstellungen liegen synchronisiert unter `fuelSettings`.

## Veröffentlichen

Jeder Push auf `main` baut die App und stellt sie auf Firebase Hosting und GitHub Pages. Firebase Hosting veröffentlicht auf die Website `lockedin-official` (siehe `firebase.json`). Dafür braucht das Repo das Secret `FIREBASE_SERVICE_ACCOUNT`, den privaten Schlüssel eines Dienstkontos aus den Firebase-Projekteinstellungen. Der Stand vom 28.11.2026 liegt zusätzlich im Branch `backup/2026-11-28`.

## WHOOP (Tab „Heute“)

Der erste Tab „Heute“ zeigt Tageswerte von WHOOP (Recovery, HRV, Ruhepuls, Schlaf mit Phasen, Strain, Kalorien, Schritte, Blutsauerstoff, Hauttemperatur, Atemfrequenz) für einen gewählten Tag und den Verlauf der letzten 7 Tage. Es kann immer nur ein Anbieter verbunden sein (Garmin folgt).

Technik (`functions/`, Cloud Functions in `europe-west3`, Basis-URL `https://europe-west3-lockedin-49486.cloudfunctions.net/whoop`):

| Adresse | Zweck |
|---|---|
| `POST /start` | App holt den Link zur WHOOP-Anmeldung (mit Firebase-ID-Token) |
| `GET /callback` | Redirect-URL bei WHOOP: Tokens holen, letzte 30 Tage laden, zurück zur App (`?whoop=connected#heute`) |
| `POST /webhook` | Webhook-URL bei WHOOP (Model Version v2): Signatur prüfen (`X-WHOOP-Signature`), letzte 3 Tage neu holen |
| `POST /sync` · `POST /disconnect` | Aktualisieren bzw. Trennen (widerruft den Zugriff bei WHOOP und löscht Tokens und WHOOP-Daten) |
| `whoopSync` | alle 3 Stunden: Strain und Schritte (ohne Webhook) und Tokens frisch halten |

Die Tageswerte landen in `users/{uid}/data/health` (die App liest nur). Tokens liegen in `whoopTokens/{uid}`, die Zuordnung in `whoopUsers/{whoopUserId}`; beides ist per Firestore-Regeln für die App gesperrt. Die Umrechnung steckt in `functions/whoop-data.js` und ist mit `cd functions && npm test` getestet.

Einrichtung:
1. App im WHOOP Developer Dashboard anlegen: Scopes `offline`, `read:recovery`, `read:cycles`, `read:sleep`, `read:profile`; Redirect-URL `…/whoop/callback`; Webhook-URL `…/whoop/webhook` (v2); Privacy Policy `https://lockedin-official.web.app/privacy/`. Neue Apps erlauben bis zu 10 WHOOP-Nutzer (Sandbox), mehr über die Tier-Anfrage im Dashboard.
2. Client ID und Client Secret als GitHub-Secrets `WHOOP_CLIENT_ID` und `WHOOP_CLIENT_SECRET` hinterlegen. Der Job `deploy-functions` schreibt sie in den Secret Manager und veröffentlicht die Functions; ohne die Secrets wird er übersprungen.
3. Das Dienstkonto aus `FIREBASE_SERVICE_ACCOUNT` braucht für Functions zusätzlich die Rollen Cloud Functions Admin, Cloud Run Admin, Service Account User, Cloud Build Editor, Artifact Registry Administrator, Secret Manager Admin, Cloud Scheduler Admin und Service Usage Admin.
