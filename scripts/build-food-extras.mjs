/*
 * Erzeugt public/foods-extra.json: Ergänzungen zur Lebensmittel-Datenbank (public/foods-de.json).
 * Ausführen: node scripts/build-food-extras.mjs
 *
 * Drei Arten von Einträgen, jeweils pro 100 g: [name, kcal, protein, kohlenhydrate, fett, hinweis]
 *  1. Österreichische Namen für Lebensmittel, die im BLS anders heißen. Werte 1:1 aus dem BLS-Eintrag.
 *  2. Sportprodukte aus USDA FoodData Central (SR Legacy), übernommen aus dem Paket tempo-food-db 1.0.0.
 *  3. Österreichische Gerichte, die im BLS fehlen: aus BLS-Zutaten nach einem typischen Rezept berechnet.
 *     Das sind Schätzungen; sie tragen in der App den Hinweis „geschätzt aus Rezept“.
 */
import { readFileSync, writeFileSync } from 'node:fs'

const base = JSON.parse(readFileSync(new URL('../public/foods-de.json', import.meta.url), 'utf8')).foods
const byName = new Map(base.map((f) => [f[0], f]))
const get = (name) => {
  const f = byName.get(name)
  if (!f) throw new Error(`Nicht im BLS gefunden: ${name}`)
  return f
}
const r1 = (v) => Math.round(v * 10) / 10

/* 1. Österreichische Namen → BLS-Eintrag */
const ALIASES = [
  ['Semmel', 'Weizenbrötchen'],
  ['Kaisersemmel', 'Weizenbrötchen'],
  ['Mohnsemmel', 'Weizenbrötchen mit Mohn'],
  ['Sesamsemmel', 'Weizenbrötchen mit Sesam'],
  ['Vollkornsemmel', 'Vollkornbrötchen'],
  ['Dinkelweckerl', 'Dinkelbrötchen'],
  ['Marmelade', 'Konfitüre extra'],
  ['Nudeln gekocht', 'Teigwaren eifrei, gekocht'],
  ['Nudeln roh', 'Teigwaren eifrei, roh'],
  ['Eiernudeln gekocht', 'Eierteigwaren gekocht'],
  ['Powidl', 'Pflaumenmus'],
  ['Magertopfen', 'Speisequark Magerstufe, Magerquark < 10 % Fett i. Tr.'],
  ['Topfen 20 %', 'Speisequark Halbfettstufe, 20 % Fett i. Tr.'],
  ['Topfen 40 %', 'Speisequark Fettstufe, 40 % Fett i. Tr.'],
  ['Hüttenkäse', 'Körniger Frischkäse < 10 % Fett i. Tr.'],
  ['Schlagobers', 'Schlagsahne mind. 36 % Fett'],
  ['Topfenstrudel', 'Quarkstrudel (Strudelteig)'],
  ['Kaiserschmarrn', 'Kaiserschmarren (mit Milch 3,5 % Fett) gebraten'],
  ['Krapfen mit Marillenmarmelade', 'Berliner/Pfannkuchen/Krapfen (Hefeteig) frittiert, gefüllt mit Konfitüre'],
  ['Palatschinke', 'Pfannkuchen/Eierkuchen, ungesüßt, mit Milch 3,5 % Fett, gebraten'],
  ['Eierschwammerl roh', 'Pfifferling roh'],
  ['Eierschwammerl gedünstet', 'Pfifferling gedünstet'],
  ['Paradeiser', 'Tomate roh'],
  ['Erdäpfel gekocht', 'Kartoffel geschält, gekocht'],
  ['Erdäpfel roh', 'Kartoffel geschält, roh'],
  ['Karfiol', 'Blumenkohl gekocht'],
  ['Kohlsprossen', 'Rosenkohl gekocht'],
  ['Fisolen', 'Grüne Bohnen gekocht'],
  ['Melanzani', 'Aubergine roh'],
  ['Marille', 'Aprikose roh'],
  ['Zwetschke', 'Pflaume roh'],
  ['Ribisel', 'Johannisbeere rot, roh'],
  ['Kukuruz (Zuckermais)', 'Zuckermais gekocht'],
  ['Häuptelsalat', 'Kopfsalat roh'],
  ['Vogerlsalat', 'Feldsalat/Rapunzel, roh'],
  ['Rote Rüben gekocht', 'Rote Rübe/Rote Bete, gekocht'],
  ['Weißkraut', 'Weißkohl roh'],
  ['Kren', 'Meerrettich roh'],
  ['Staubzucker', 'Puderzucker'],
  ['Germ (frisch)', 'Backhefe frisch (Frischbackhefe)'],
  ['Faschiertes gemischt', 'Rind/Schwein, Hackfleisch gemischt, roh'],
  ['Faschierte Laibchen', 'Frikadellen gebraten'],
  ['Stelze', 'Schweinshaxe geschmort, ohne Sauce'],
  ['Extrawurst', 'Lyoner/Lyoner Wurst'],
  ['Schnaps (Obstler)', 'Obstbrand/Obstwasser'],
]

/* 2. Sportprodukte: USDA FoodData Central, SR Legacy (gemeinfrei) */
const USDA = [
  ['Proteinpulver (Molke/Whey)', 352, 78.1, 6.3, 1.6, 'Beverages, Protein powder whey based'],
  ['Proteinpulver (Whey-Isolat)', 359, 58.1, 29.1, 1.2, 'Beverages, Whey protein powder isolate'],
  ['Proteinpulver (Soja)', 388, 55.6, 28.9, 5.6, 'Beverages, Protein powder soy based'],
  ['Proteinriegel', 415, 28, 48.7, 12, 'Snack, BALANCE, original bar'],
  ['Energieriegel (Hafer, Frucht)', 346, 14.7, 65.4, 5.9, 'Snacks, CLIF BAR, mixed flavors'],
  ['Energydrink', 43, 0.5, 10.2, 0, 'Beverages, Energy drink, RED BULL'],
  ['Energydrink zuckerfrei', 5, 0.3, 0.7, 0.1, 'Beverages, Energy drink, RED BULL, sugar free'],
  ['Sportgetränk (Iso, trinkfertig)', 26, 0, 6.4, 0, 'Beverages, Gatorade, ready-to-drink'],
]

/* 3. Gerichte aus BLS-Zutaten (Mengen in g für ein typisches Rezept) */
const EI = 'Hühnerei roh'
const MILCH = 'Vollmilch frisch, 3,5 % Fett, pasteurisiert'
const BUTTER = 'Butter mild gesäuert'
const MEHL = 'Weizen Mehl, Type 405'
const BROESEL = 'Paniermehl/Semmelbrösel/Semmelmehl'
const ZUCKER = 'Zucker weiß (Raffinadezucker/Weißzucker)'
const RECIPES = [
  ['Kaspressknödel', [['Weizenbrötchen', 250], ['Bergkäse mind. 45 % Fett i. Tr.', 150], [EI, 100], [MILCH, 125], ['Speisezwiebel roh', 50], [BUTTER, 10], ['Rapsöl/Rüböl', 25]]],
  ['Marillenknödel (Topfenteig)', [['Speisequark Halbfettstufe, 20 % Fett i. Tr.', 250], [MEHL, 100], [EI, 50], [BUTTER, 70], ['Aprikose roh', 300], [BROESEL, 60], [ZUCKER, 20]]],
  ['Topfenknödel', [['Speisequark Halbfettstufe, 20 % Fett i. Tr.', 250], [MEHL, 60], [EI, 50], [BUTTER, 70], [BROESEL, 60], [ZUCKER, 20]]],
  ['Eiernockerl', [['Eierteigwaren gekocht', 250], [EI, 150], [BUTTER, 20]]],
  ['Liptauer (Aufstrich)', [['Speisequark Fettstufe, 40 % Fett i. Tr.', 250], [BUTTER, 60], ['Speisezwiebel roh', 30]]],
]

const out = []
for (const [name, source] of ALIASES) {
  const [, kcal, p, c, f] = get(source)
  out.push([name, kcal, p, c, f, `BLS: ${source}`])
}
for (const [name, kcal, p, c, f, src] of USDA) out.push([name, kcal, p, c, f, `USDA: ${src}`])
for (const [name, parts] of RECIPES) {
  let g = 0
  const sum = [0, 0, 0, 0]
  for (const [source, grams] of parts) {
    const [, kcal, p, c, f] = get(source)
    g += grams
    ;[kcal, p, c, f].forEach((v, i) => (sum[i] += (v * grams) / 100))
  }
  out.push([name, Math.round((sum[0] / g) * 100), r1((sum[1] / g) * 100), r1((sum[2] / g) * 100), r1((sum[3] / g) * 100), 'geschätzt aus Rezept'])
}

writeFileSync(
  new URL('../public/foods-extra.json', import.meta.url),
  JSON.stringify({
    attribution:
      'Ergänzungen: österreichische Namen mit Werten aus dem BLS 4.0; Sportprodukte aus USDA FoodData Central (SR Legacy, über tempo-food-db, CC BY 4.0, TempoLife); Gerichte aus BLS-Zutaten berechnet.',
    foods: out,
  }),
)
console.log(`${out.length} Ergänzungen geschrieben`)
for (const row of out) console.log(row.slice(0, 5).join(' | '), row[5] ? `(${row[5]})` : '')
