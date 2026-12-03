import {
  Activity,
  Apple,
  Ban,
  Bed,
  Bike,
  BookOpen,
  Brain,
  CircleCheck,
  Coffee,
  Droplet,
  Dumbbell,
  Footprints,
  HeartPulse,
  Leaf,
  Moon,
  NotebookPen,
  PersonStanding,
  Pill,
  Salad,
  Smartphone,
  Snowflake,
  Sun,
  Timer,
  Waves,
  Beef,
} from 'lucide-react'
import { t } from './i18n'

/** Auswahl für Habits. Der Schlüssel wird beim Habit gespeichert. */
export const HABIT_ICONS = {
  water: { icon: Droplet, get label() { return t('Wasser') } },
  sport: { icon: HeartPulse, get label() { return t('Sport') } },
  sleep: { icon: Moon, get label() { return t('Schlaf') } },
  protein: { icon: Beef, get label() { return t('Protein') } },
  food: { icon: Salad, get label() { return t('Ernährung') } },
  fruit: { icon: Apple, get label() { return t('Obst') } },
  stretch: { icon: PersonStanding, get label() { return t('Mobility') } },
  strength: { icon: Dumbbell, get label() { return t('Kraft') } },
  steps: { icon: Footprints, get label() { return t('Schritte') } },
  bike: { icon: Bike, get label() { return t('Rad') } },
  swim: { icon: Waves, get label() { return t('Schwimmen') } },
  cold: { icon: Snowflake, get label() { return t('Kälte') } },
  sun: { icon: Sun, get label() { return t('Draußen') } },
  rest: { icon: Bed, get label() { return t('Erholung') } },
  mind: { icon: Brain, get label() { return t('Meditation') } },
  read: { icon: BookOpen, get label() { return t('Lesen') } },
  journal: { icon: NotebookPen, get label() { return t('Tagebuch') } },
  supplements: { icon: Pill, get label() { return t('Supplements') } },
  coffee: { icon: Coffee, get label() { return t('Koffein') } },
  screen: { icon: Smartphone, get label() { return t('Bildschirmzeit') } },
  no: { icon: Ban, get label() { return t('Verzicht') } },
  time: { icon: Timer, get label() { return t('Zeit') } },
  green: { icon: Leaf, get label() { return t('Gesund') } },
  activity: { icon: Activity, get label() { return t('Aktivität') } },
  check: { icon: CircleCheck, get label() { return t('Allgemein') } },
}

// Vorschlag nach Stichwort im Namen (Reihenfolge = Priorität)
const KEYWORDS = [
  [/wasser|trink|liter|\bl\b|water|drink/i, 'water'],
  [/schlaf|schlief|geschlafen|bett|sleep|slept|bed/i, 'sleep'],
  [/protein|eiwei/i, 'protein'],
  [/mobil|dehn|stretch|yoga/i, 'stretch'],
  [/kraft|gym|hantel|liegest/i, 'strength'],
  [/schritt|spazier|geh|step|walk/i, 'steps'],
  [/rad|bike|fahrrad/i, 'bike'],
  [/schwimm|swim/i, 'swim'],
  [/lauf|jogg|run/i, 'steps'],
  [/sport|training|workout|bewegung/i, 'sport'],
  [/obst|frucht|apfel|fruit|apple/i, 'fruit'],
  [/gemüse|essen|ernähr|kalorie|zucker|salat|vegetable|eat|food|sugar|salad/i, 'food'],
  [/kalt|eisbad|dusch|cold|ice bath|shower/i, 'cold'],
  [/sonne|draußen|frische luft|licht|sun|outside|outdoor/i, 'sun'],
  [/medit|atem|achtsam|breath|mindful/i, 'mind'],
  [/les|buch|read|book/i, 'read'],
  [/tagebuch|journal|notiz/i, 'journal'],
  [/vitamin|supplement|kreatin|creatine|magnes|pille|pill/i, 'supplements'],
  [/kaffee|koffein|coffee|caffeine/i, 'coffee'],
  [/handy|bildschirm|social|screen|phone/i, 'screen'],
  [/kein|ohne|verzicht|alkohol|rauch|\bno\b|without|alcohol|smok/i, 'no'],
  [/pause|erhol|ruhe|rest|recover/i, 'rest'],
]

export function suggestIcon(name) {
  for (const [re, key] of KEYWORDS) if (re.test(name)) return key
  return 'check'
}

/** Icon-Schlüssel eines Habits – ältere Habits ohne gespeichertes Icon bekommen einen Vorschlag */
export const iconKeyOf = (habit) => (HABIT_ICONS[habit.icon] ? habit.icon : HABIT_ICONS[habit.id] ? habit.id : suggestIcon(habit.name))
