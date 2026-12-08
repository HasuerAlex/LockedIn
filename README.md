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
| `src/components/PlanTab.jsx` | Tab „Plan“: Trainingsplan bis zum Ziel erstellen, neu berechnen oder löschen; Überblick mit Phasen, Wochenumfang, Zonen und Tests |
| `src/lib/trainingPlan.js` | Plan-Generator: Phasen, 3:1-Belastung, Einheiten mit Watt/Pace, Tests alle 6 Wochen, Verteilung auf die Wochentage |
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

## Trainingsplan

Der Tab „Plan“ (zwischen Training und Habits) ist freiwillig. Erst „Plan erstellen“ trägt Einheiten in den Trainingskalender ein (`plans[weekKey]`, markiert mit `plan: true` und einer Beschreibung in `details`). Grundlage sind das Ziel (Wettkampf und Datum), die Stunden pro Woche, die freie Zeit je Wochentag und der aktuelle Stand (FTP, 5- oder 10-km-Zeit, Schwimmtempo pro 100 m). Der Plan läuft in Phasen (Grundlage, Aufbau, Spitze, Tapering), mit jeder 4. Woche leichter, etwa 80 % locker und harten Tagen nie direkt hintereinander. Alle 6 Wochen ersetzen ein FTP-Test eine Zone-2-Ausfahrt und ein 5-km-Test einen lockeren Lauf. Bei jedem Erstellen und Neuberechnen werden eigene offene Einheiten ab heute ausgeblendet: einmalige wandern in `trainingPlan.stash.sessions`, wiederkehrende werden in den Planwochen übersprungen (`stash.skipped`). Löschen holt beides zurück. Neu berechnen ersetzt nur offene Plan-Einheiten ab heute; erledigte bleiben. In der Tagesansicht gibt es „Krank gewesen“: Plan-Einheiten an diesem Tag fallen aus (`cancelled`), die nächsten 3 Tage werden locker und kürzer; das Original steht in `orig` und kommt zurück, wenn man den Haken wieder entfernt. Tage ohne Einheiten haben keine Bewertung und keine Notizen. Einstellungen und Wochenüberblick liegen unter `trainingPlan`.

## Fueling-Rechner

Der Tab „Fueling“ (`src/components/FuelingCalculator.jsx`, Rechenlogik in `src/lib/fueling.js`) plant Kohlenhydrate, Flüssigkeit und Natrium für eine Einheit oder ein Rennen. Dauer und Intensität kommen aus der Trainingseinheit; steht am selben Tag eine weitere Ausdauereinheit, rechnet er mit mehr Kohlenhydraten. Unter „Meine Produkte“ trägst du ein, was du dabeihast (Name, Art, Kohlenhydrate, Anzahl); der Einnahmeplan legt für jedes ganze Stück und jede Flasche eine Uhrzeit fest und sagt, ob etwas fehlt oder übrig bleibt. Er orientiert sich am Ablauf des Nduranz Fueling Calculator (Art, Intensität, Temperatur, Gewicht, Dauer), rechnet aber mit eigenen Richtwerten und dem genauen Gewicht aus dem Profil. Dazu kommen Darm-Training als Obergrenze (60, 90 oder 120 g/h), salziger Schweiß, Koffein für Wettkämpfe, sowie Empfehlungen für davor und danach. Produkte (`items`) und Einstellungen liegen synchronisiert unter `fuelSettings`.

## Veröffentlichen

Jeder Push auf `main` baut die App und stellt sie auf Firebase Hosting und GitHub Pages. Firebase Hosting veröffentlicht auf die Website `lockedin-official` (siehe `firebase.json`). Dafür braucht das Repo das Secret `FIREBASE_SERVICE_ACCOUNT`, den privaten Schlüssel eines Dienstkontos aus den Firebase-Projekteinstellungen. Der Stand vom 28.11.2026 liegt zusätzlich im Branch `backup/2026-11-28`.
