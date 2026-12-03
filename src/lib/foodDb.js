/*
 * Lebensmittel-Datenbank für die Suche im Ess-Tracker.
 * Quelle: public/foods-de.json, erzeugt aus @thereforejs/foods (Bundeslebensmittelschlüssel 4.0 u. a., CC BY 4.0).
 * Die Datei (~100 KB komprimiert) wird erst geladen, wenn die Suche geöffnet wird.
 */

let cache = null

const fetchJson = (url) =>
  fetch(url).then((r) => {
    if (!r.ok) throw new Error(`HTTP ${r.status}`)
    return r.json()
  })

const toFood = (extra) => ([name, kcal, protein, carbs, fat, note]) => ({
  name,
  kcal,
  protein,
  carbs,
  fat,
  note: note || null, // Herkunft bei Ergänzungen: „BLS: …“, „USDA: …“ oder „geschätzt aus Rezept“
  extra,
  key: normalize(name),
  words: normalize(name, true).split(/[\s,/()-]+/).filter(Boolean),
})

export function loadFoodDb() {
  if (!cache) {
    // Basis (BLS u. a.) + Ergänzungen (österreichische Namen, Sportprodukte, Gerichte); siehe scripts/build-food-extras.mjs
    cache = Promise.all([fetchJson('foods-de.json'), fetchJson('foods-extra.json').catch(() => ({ foods: [] }))])
      .then(([base, extra]) => ({
        attribution: [base.attribution, extra.attribution].filter(Boolean).join(' '),
        foods: [...extra.foods.map(toFood(true)), ...base.foods.map(toFood(false))],
      }))
      .catch((e) => {
        cache = null // beim nächsten Öffnen erneut versuchen
        throw e
      })
  }
  return cache
}

/** Kleinbuchstaben, ohne Leerzeichen (der BLS schreibt oft getrennt: „Hafer Flocken“) */
function normalize(text, keepSpaces = false) {
  const t = text.toLowerCase().replace(/ß/g, 'ss')
  return keepSpaces ? t : t.replace(/[\s-]+/g, '')
}

// Alltagswörter (auch österreichisch) → Begriffe im BLS
const SYNONYMS = {
  ei: ['hühnerei', 'eier'],
  eier: ['hühnerei'],
  nudeln: ['teigwaren'],
  pasta: ['teigwaren'],
  brokkoli: ['broccoli'],
  quark: ['speisequark', 'quark'],
  topfen: ['speisequark', 'magerquark'],
  paradeiser: ['tomate'],
  paradeis: ['tomate'],
  erdäpfel: ['kartoffel'],
  erdapfel: ['kartoffel'],
  kartoffeln: ['kartoffel'],
  hendl: ['hähnchen'],
  huhn: ['hähnchen', 'huhn'],
  faschiertes: ['hackfleisch'],
  marille: ['aprikose'],
  marillen: ['aprikose'],
  karfiol: ['blumenkohl'],
  obers: ['sahne'],
  schlagobers: ['schlagsahne'],
  semmel: ['brötchen'],
  kren: ['meerrettich'],
  fisolen: ['bohnen'],
  kohlsprossen: ['rosenkohl'],
  melanzani: ['aubergine'],
  zwetschken: ['zwetschge', 'pflaume'],
  ribisel: ['johannisbeere'],
  germ: ['hefe'],
  porridge: ['haferflocken', 'haferbrei'],
  oatmeal: ['haferflocken'],
  müsliriegel: ['müsliriegel', 'müsli-riegel'],
  iso: ['isotonisch', 'sportgetränk'],
  sportgetränk: ['sportgetränk', 'isotonisch'],
  marmelade: ['marmelade', 'konfitüre'],
  whey: ['proteinpulver'],
  protein: ['protein'],
  eiweiß: ['protein', 'eiweiß'],
  eiweißpulver: ['proteinpulver'],
  redbull: ['energydrink'],
  weckerl: ['weckerl', 'brötchen', 'semmel'],
  brötchen: ['brötchen', 'semmel'],
  schwammerl: ['eierschwammerl', 'pilz', 'champignon'],
  // Englische Suchwörter → deutsche Namen in der Datenbank
  banana: ['banane'], apple: ['apfel'], oats: ['haferflocken'], rice: ['reis'], chicken: ['hähnchen'], egg: ['hühnerei'], eggs: ['hühnerei'],
  milk: ['milch'], bread: ['brot'], potato: ['kartoffel'], potatoes: ['kartoffel'], cheese: ['käse'], yogurt: ['joghurt'], yoghurt: ['joghurt'],
  salmon: ['lachs'], tuna: ['thunfisch'], beef: ['rind'], pork: ['schwein'], honey: ['honig'], peanut: ['erdnuss'], almonds: ['mandel'],
  nuts: ['nüsse', 'nuss'], oil: ['öl'], water: ['wasser'], coffee: ['kaffee'], tea: ['tee'], tomato: ['tomate'], carrot: ['möhre', 'karotte'],
  spinach: ['spinat'], beans: ['bohnen'], lentils: ['linsen'], granola: ['müsli'], cereal: ['müsli', 'cornflakes'], juice: ['saft'],
  beer: ['bier'], wine: ['wein'], chocolate: ['schokolade'], fries: ['pommes'], sugar: ['zucker'], noodles: ['teigwaren', 'nudeln'],
  turkey: ['pute', 'truthahn'], ham: ['schinken'], sausage: ['wurst'], fish: ['fisch'], strawberries: ['erdbeere'], berries: ['beere'],
  orange: ['orange'], pear: ['birne'], grapes: ['weintraube'], cucumber: ['gurke'], pepper: ['paprika'], onion: ['zwiebel'], salad: ['salat'],
  cake: ['kuchen'], cookie: ['keks'], cookies: ['keks'], cream: ['sahne'], bar: ['riegel'], drink: ['getränk'],
}

// Liefert [Suchbegriff, ist Synonym?]; ein direkter Treffer zählt mehr als einer über ein Synonym
const alternatives = (token) => {
  const t = normalize(token)
  const syn = (SYNONYMS[t] ?? []).map((s) => normalize(s)).filter((x) => x !== t)
  // Sehr kurze Wörter („ei“, „iso“) nur über ihre Synonyme suchen, sonst passt „iso“ auch auf „Risotto“
  if (syn.length && t.length <= 3) return syn.map((a) => [a, false])
  return [[t, false], ...syn.map((a) => [a, true])]
}

/** Suche: jedes Wort der Anfrage muss vorkommen; Treffer am Anfang und kurze Namen zuerst */
export function searchFoods(db, query, limit = 40) {
  const tokens = query.trim().split(/\s+/).filter((t) => t.length >= 2)
  if (!tokens.length) return []
  const alts = tokens.map(alternatives)
  const results = []
  for (const food of db.foods) {
    let score = 0
    let ok = true
    for (let i = 0; i < alts.length; i++) {
      let best = -1
      for (const [a, isSynonym] of alts[i]) {
        if (!food.key.includes(a)) continue
        // genauer Name > erstes Wort > ganzes Wort > Namensanfang > Wortanfang > irgendwo drin
        const after = food.key[a.length]
        const s =
          food.key.startsWith(a) && (after === undefined || !/[a-zäöü]/.test(after))
            ? 6
            : food.words[0] === a
              ? 5
              : food.words.includes(a)
                ? 4
                : food.key.startsWith(a)
                  ? 3
                  : food.words.some((w) => w.startsWith(a))
                    ? 2
                    : 1
        const sc = isSynonym ? s - 3 : s
        if (sc > best) best = sc
      }
      if (best < 0) {
        ok = false
        break
      }
      score += best * (i === 0 ? 40 : 15)
    }
    if (!ok) continue
    score -= food.name.length * 0.6
    if (/beikost|säugling/i.test(food.name)) score -= 60
    if (food.extra) score += 6
    if (/\b(roh|natur|gekocht)\b/.test(food.name)) score += 4
    // Weiterverarbeitetes nur oben, wenn danach gesucht wird
    const processed = food.name.match(/\b(mehl|grieß|kleie|pulver|sirup|stärke|grütze)\b/i)
    if (processed && !query.toLowerCase().includes(processed[1].toLowerCase())) score -= 25
    results.push([score, food])
  }
  results.sort((a, b) => b[0] - a[0])
  return results.slice(0, limit).map((r) => r[1])
}

/** Nährwerte für eine Menge in Gramm */
export const portion = (per100, grams) => ({
  kcal: Math.round((per100.kcal * grams) / 100),
  protein: Math.round((per100.protein * grams) / 10) / 10,
  carbs: Math.round((per100.carbs * grams) / 10) / 10,
  fat: Math.round((per100.fat * grams) / 10) / 10,
})
