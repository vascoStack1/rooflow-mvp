import gebrekenData from '../data/gebreken.json' with { type: 'json' }
import { compactText, recognizeItem, type ListItem } from './recognize.ts'

export type Afmeting = 'lxb' | 'oppervlakte' | 'lengte' | 'geen'

// Lists: defaults from src/data/gebreken.json (copied from "Standaard gebreken Dakheboud.xlsx"), changes are stored
// in localStorage ("Lijsten beheren") and replace the defaults until "Terug naar standaard".
export type ComponentData = { name: string; label: string; afmeting: Afmeting; eigenschappen: string[]; gebreken: string[] }
export type CategoryData = { id: string; name: string; materials: string[]; brands: string[]; onderdelen: ComponentData[] }
export type ListCategory = { name: string; materialAndBrand: boolean; onderdelen: ComponentData[] }
export type ListsData = { actions: string[]; materials: ListItem[]; brands: ListItem[]; categories: ListCategory[] }

export function defaultLists(): ListsData {
  const data = gebrekenData as unknown as {
    acties: string[]
    materialen: { name: string; aliassen: string[] }[]
    merken: { name: string; aliassen: string[] }[]
    categories: { name: string; materiaalEnMerk: boolean; onderdelen: ComponentData[] }[]
  }
  const copy = <T,>(value: T): T => JSON.parse(JSON.stringify(value))
  return {
    actions: [...data.acties],
    materials: data.materialen.map((item) => ({ name: item.name, aliases: [...item.aliassen] })),
    brands: data.merken.map((item) => ({ name: item.name, aliases: [...item.aliassen] })),
    categories: data.categories.map((category) => ({ name: category.name, materialAndBrand: category.materiaalEnMerk, onderdelen: copy(category.onderdelen) })),
  }
}

export let LISTS: ListsData = defaultLists()
export let CATEGORIES: CategoryData[] = []
export let ACTIONS: string[] = []
export let MATERIAL_ITEMS: ListItem[] = []
export let BRAND_ITEMS: ListItem[] = []

// Makes the lists the active ones for every form and for the speech parser
export function applyLists(lists: ListsData) {
  LISTS = lists
  MATERIAL_ITEMS = lists.materials
  BRAND_ITEMS = lists.brands
  ACTIONS = lists.actions
  CATEGORIES = lists.categories.map((category) => ({
    id: category.name,
    name: category.name,
    materials: category.materialAndBrand ? lists.materials.map((item) => item.name) : [],
    brands: category.materialAndBrand ? lists.brands.map((item) => item.name) : [],
    onderdelen: category.onderdelen,
  }))
  rebuildSpeechIndex()
}

export const DEFAULT_CATEGORY = 'Dakvlak plat'
export const categoryOf = (name: string) => CATEGORIES.find((category) => category.name === name) ?? CATEGORIES[0]
export const componentOf = (category: string, name: string) => categoryOf(category).onderdelen.find((item) => item.label === name || item.name === name)
export const afmetingOf = (category: string, component: string): Afmeting => componentOf(category, component)?.afmeting ?? 'oppervlakte'
export const unitForKind = (kind: Afmeting) => (kind === 'lxb' ? 'cm' : kind === 'lengte' ? 'm¹' : kind === 'oppervlakte' ? 'm²' : '')

export type Draft = {
  category: string
  roofSection: string
  component: string
  defect: string
  action: string
  size: string
  width: string
  unit: string
  material: string
  brand: string
  tags: string[]
  count: string
  note: string
  suggestedType: string
}

export const EMPTY_DRAFT: Draft = { suggestedType: '', category: DEFAULT_CATEGORY, roofSection: '', component: '', defect: '', action: '', size: '', width: '', unit: '', material: '', brand: '', tags: [], count: '1', note: '' }

export const fmtNum = (n: number) => String(n).replace('.', ',')

export const NUM_WORDS: Record<string, string> = {
  nul: '0', één: '1', een: '1', twee: '2', drie: '3', vier: '4', vijf: '5', zes: '6', zeven: '7', acht: '8', negen: '9', tien: '10',
  elf: '11', twaalf: '12', dertien: '13', veertien: '14', vijftien: '15', zestien: '16', zeventien: '17', achttien: '18', negentien: '19',
  twintig: '20', dertig: '30', veertig: '40', vijftig: '50', zestig: '60', zeventig: '70', tachtig: '80', negentig: '90', honderd: '100',
}
export const NUM_WORD_PATTERN = Object.keys(NUM_WORDS).sort((a, b) => b.length - a.length).join('|')

export type Recognition = { kind: 'Merk' | 'Materiaal'; name: string; from: string }
export type ParsedSpeech = Draft & { unknownType: string; recognized: Recognition[] }

export const CATEGORY_KEYWORDS: [RegExp, string][] = [
  [/^ballast/, 'Ballast'],
  [/^doorvoer/, 'Doorvoeren'],
  [/^lood/, 'Loodslabben / loodvervanger'],
  [/^(opgaand|dakrand)/, 'Dakranden / opgaand werk'],
]

export const STOPWORDS = new Set(
  ('de het een is zijn van in op er aan met en te dat die dit deze bij voor door over tot niet ook maar worden wordt werd heeft hebben had moet moeten ' +
    'kan kunnen zou zal naar uit om als dan nog wel geen heel zeer erg veel zo nu ik je we wij hier daar waarbij ongeveer circa ca onder boven rond rondom tegen ' +
    'dus want omdat waar wat hoe sinds plaatselijk komt adviseer adviseren zodat beter toe brengen genoemd maat').split(' '),
)

// Irregular forms and conjugations that a suffix rule cannot reduce: "gescheurd" -> scheur, "lekt" -> lek.
export const ALIASES: Record<string, string> = {
  lekt: 'lek', lekken: 'lek', lekkage: 'lek', lekkages: 'lek', gelekt: 'lek', lekke: 'lek', lekkend: 'lek',
  gescheurd: 'scheur', gescheurde: 'scheur', scheuren: 'scheur', scheurtje: 'scheur', scheurtjes: 'scheur', scheurt: 'scheur',
  gebroken: 'breuk', breekt: 'breuk', breuken: 'breuk', kapot: 'breuk', gebarsten: 'barst', barsten: 'barst',
  verstopt: 'verstop', verstopping: 'verstop', losgeraakt: 'losgeraak', losgekomen: 'losgeraak', loslaat: 'losgeraak', losgelaten: 'losgeraak',
  ontbreekt: 'ontbreek', ontbreken: 'ontbreek', ontbrekend: 'ontbreek', verdwenen: 'ontbreek', vervuild: 'vervuil', vervuilt: 'vervuil',
}

export const SUFFIXES = ['vorming', 'ingen', 'ing', 'heden', 'heid', 'elijk', 'lijk', 'en', 'es', 's', 'e', 't', 'd']

export function stemWord(raw: string): string {
  let w = raw.toLowerCase()
  if (ALIASES[w]) return ALIASES[w]
  if (/^ge/.test(w) && /(d|t|en)$/.test(w) && w.length > 6) w = w.slice(2)
  if (ALIASES[w]) return ALIASES[w]
  for (const suffix of SUFFIXES) {
    // Single letters are only stripped from longer words, so "grind" stays "grind" but "vervuild" becomes "vervuil".
    const minLength = suffix.length === 1 ? (suffix === 's' ? 6 : 7) : suffix.length + 4
    if (w.endsWith(suffix) && w.length >= minLength) return w.slice(0, -suffix.length)
  }
  return w
}

export const stemsMatch = (a: string, b: string) => a === b || (Math.min(a.length, b.length) >= 5 && (a.includes(b) || b.includes(a)))
export const tokenMatches = (token: { word: string; stem: string }, stem: string) => stemsMatch(token.stem, stem) || (stem.length >= 5 && token.word.includes(stem))
export const wordsOf = (text: string) => text.toLowerCase().match(/[\p{L}\d][\p{L}\d'’,.-]*[\p{L}\d]|[\p{L}\d]/gu) ?? []
export const contentStems = (text: string) =>
  [...new Set(wordsOf(text).filter((word) => !STOPWORDS.has(word) && /\p{L}/u.test(word) && (word.length >= 3 || ALIASES[word])).map(stemWord))]

// Stems that occur in many standard defect texts say little ("dakbedekking"), so they count less.
export let STEM_DF = new Map<string, number>()
export type SpeechEntry = { category: string; component: ComponentData; nameStems: string[]; defects: { text: string; stems: string[] }[] }
export let SPEECH_INDEX: SpeechEntry[] = []
export let ALL_TAGS: string[] = []
export function rebuildSpeechIndex() {
  STEM_DF = new Map()
  SPEECH_INDEX = CATEGORIES.flatMap((category) =>
    category.onderdelen.map((component) => {
      const defects = component.gebreken.map((text) => ({ text, stems: contentStems(text) }))
      for (const entry of defects) for (const stem of entry.stems) STEM_DF.set(stem, (STEM_DF.get(stem) ?? 0) + 1)
      return { category: category.name, component, nameStems: contentStems(component.label), defects }
    }),
  )
  ALL_TAGS = [...new Set(CATEGORIES.flatMap((category) => category.onderdelen.flatMap((component) => component.eigenschappen)))]
}
export const stemWeight = (stem: string) => ((STEM_DF.get(stem) ?? 0) > 6 ? 0.4 : 1)
export const DEFECT_WORD = /^(scheur|vocht|lek|corros|roest|loszit|gat\b|gaten|beschadig|schimmel|rot\b|defect|barst|breuk|verstop)/u

// Spoken synonyms that point to a component: the strongest match per sentence wins, not the first one mentioned.
export const SYNONYMS: { component: RegExp; words: RegExp }[] = [
  { component: /^hemelwaterafvoer/i, words: /^(pluvia\p{L}*|hwa|afvoer\p{L}*|hemelwater\p{L}*|regenpijp\p{L}*)$/u },
  { component: /^wateraccumulatie/i, words: /^(afschot|plas|plassen|toeloop\p{L}*|waterhuishouding|waterstand|wateroverlast|stilstaand\p{L}*)$/u },
]
const synonymHit = (label: string, word: string) => SYNONYMS.some((syn) => syn.component.test(label) && word.split('-').some((part) => syn.words.test(part)))
const escapeRe = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

export type Measure = { kind: 'lxb' | 'oppervlakte' | 'lengte'; a: string; b?: string; unit: 'cm' | 'm' | 'm²' | 'm¹' }
export const dec = (value: string) => value.replace('.', ',')
export const toNumber = (value: string) => Number(value.replace(',', '.'))

// A measure that does not fit the component's measure type is never dropped: it goes to the note.
export function fitMeasure(kind: Afmeting, m: Measure): { size: string; width: string; unit: string } | null {
  if (kind === 'geen') return null
  if (m.kind === 'lxb') {
    if (kind === 'lxb') return { size: dec(m.a), width: dec(m.b ?? ''), unit: m.unit === 'cm' ? 'cm' : 'm' }
    if (kind === 'oppervlakte') {
      const factor = m.unit === 'cm' ? 0.01 : 1
      const area = Math.round(toNumber(m.a) * toNumber(m.b ?? '0') * factor * factor * 100) / 100
      return { size: fmtNum(area), width: '', unit: 'm²' }
    }
    return null
  }
  if (m.kind === kind) return { size: dec(m.a), width: '', unit: m.unit }
  return null
}

export const measureText = (m: Measure) => (m.kind === 'lxb' ? `${dec(m.a)} × ${dec(m.b ?? '')} ${m.unit}` : `${dec(m.a)} ${m.unit}`)

export function parseSpeech(text: string, sections: string[] | null = null): ParsedSpeech {
  const out: ParsedSpeech = { ...EMPTY_DRAFT, count: '', unknownType: '', recognized: [] }
  const extraNotes: string[] = []
  let rest = text.toLowerCase()
  rest = rest.replace(/maat\s+genoemd\s*:?/gu, ' ').replace(/water\s+blijft\s+(?:er\s+)?(?:plaatselijk\s+)?staan/gu, 'waterstand')
  rest = rest.replace(new RegExp(`(?<!\\p{L})(${NUM_WORD_PATTERN})\\s+komma\\s+(${NUM_WORD_PATTERN})(?!\\p{L})`, 'gu'), (_m, a: string, b: string) => `${NUM_WORDS[a]},${NUM_WORDS[b]}`)
  rest = rest.replace(new RegExp(`(?<!\\p{L})(${NUM_WORD_PATTERN})(?=\\s*(?:meter|vierkante|stuks?|keer|bij|by|x|centimeters?|cm)(?!\\p{L}))`, 'gu'), (w) => NUM_WORDS[w])
  rest = rest.replace(new RegExp(`(?<=(?:bij|by|keer)\\s)(${NUM_WORD_PATTERN})(?!\\p{L})`, 'gu'), (w) => NUM_WORDS[w])
  const forced = CATEGORY_KEYWORDS.find(([pattern]) => wordsOf(rest).some((word) => pattern.test(word)))?.[1]

  const take = (pattern: RegExp, apply: (match: RegExpMatchArray) => void) => {
    const match = rest.match(pattern)
    if (!match) return false
    apply(match)
    rest = rest.replace(match[0], ' ')
    return true
  }

  // Roof section: "dakvlak A", "dakvlak 2", "dakvlak noord"
  take(/dakvlak\s+(?!(?:is|heeft|van|en|met|bij|op|in|de|het|een|plat)(?!\p{L}))([\p{L}\d]+)/u, (m) => {
    const token = m[1]
    const name = `Dakvlak ${token.length === 1 && /\p{L}/u.test(token) ? token.toUpperCase() : token}`
    out.roofSection = sections?.find((item) => item.toLowerCase() === name.toLowerCase()) ?? name
  })

  take(/(?:op\s+)?(?:een\s+)?combinatie[\s-]?dak/u, () => { extraNotes.push('Combinatiedak') })
  // "hoogste punt laagste punt 2 cm": a height difference, always a note (it is no measurement of the component)
  take(/hoogste\s+punt\s+(?:en\s+|tot\s+|-\s*)?laagste\s+punt\s*(?:is\s+|van\s+|ongeveer\s+)?(\d+(?:[.,]\d+)?)\s*(centimeters?|cm|millimeters?|mm|meters?|m)(?!\p{L})/u, (m) => {
    extraNotes.push(`Hoogste punt – laagste punt: ${dec(m[1])} ${/^c/.test(m[2]) ? 'cm' : /^mi/.test(m[2]) ? 'mm' : 'm'}`)
  })
  // Advice "adviseer isolatie toe te brengen afschot": the action is not in the list, so "Anders" plus a note.
  let advice = false
  take(/adviseer\w*\s+(?:(\p{L}+)\s+)?(?:toe|aan)\s+te\s+brengen\s+(?:(\p{L}+)(?!\p{L}))?/u, (m) => {
    advice = true
    const object = m[2] && !STOPWORDS.has(m[2]) ? m[2] : m[1] ?? ''
    const via = m[2] && m[1] && !STOPWORDS.has(m[2]) ? m[1] : ''
    extraNotes.push(`${object ? object.charAt(0).toUpperCase() + object.slice(1) : 'Iets'} aanbrengen${via ? ` (${via})` : ''}`)
  })

  // Measure: "100 bij 100 centimeter", "100x100 cm", "1 bij 1 meter", "12 vierkante meter", "8 meter"
  const num = '(\\d+(?:[.,]\\d+)?)'
  let measure: Measure | null = null
  take(new RegExp(`${num}\\s*(?:x|×|\\*|bij|by|keer)\\s*${num}\\s*(centimeters?|cm|meters?|m)?(?!\\p{L})`, 'u'), (m) => {
    const unit = m[3] ? (/^c/.test(m[3]) ? 'cm' : 'm') : toNumber(m[1]) >= 10 && toNumber(m[2]) >= 10 ? 'cm' : 'm'
    measure = { kind: 'lxb', a: m[1], b: m[2], unit }
  }) ||
    take(new RegExp(`${num}\\s*(?:vierkante\\s*meters?|m²|m2|m\\s*2)(?!\\p{L})`, 'u'), (m) => { measure = { kind: 'oppervlakte', a: m[1], unit: 'm²' } }) ||
    take(new RegExp(`${num}\\s*(?:centimeters?|cm)(?!\\p{L})`, 'u'), (m) => { measure = { kind: 'lengte', a: String(toNumber(m[1]) / 100), unit: 'm¹' } }) ||
    take(new RegExp(`${num}\\s*(?:strekkende\\s*meters?|meters?|m1|m¹|m)(?!\\p{L})`, 'u'), (m) => { measure = { kind: 'lengte', a: m[1], unit: 'm¹' } })

  take(/aantal\s*(?:van\s*)?(\d+)(?:\s*stuks?)?/u, (m) => { out.count = m[1] }) || take(/(\d+)\s*(?:stuks?|keer)(?!\p{L})/u, (m) => { out.count = m[1] })

  // Action
  const actions: [RegExp, string][] = [
    [/(?<!\p{L})(?:vervang\p{L}*|(?:nieuw\p{L}*\s+)?(?:plaats|aanbrengen)\p{L}*)/u, 'Vervangen'],
    [/(?<!\p{L})(?:repar\p{L}*|herstel\p{L}*)/u, 'Repareren'],
    [/(?<!\p{L})(?:reinig\p{L}*|schoonmaak\p{L}*|schoonmaken|ontstop\p{L}*|schoonvegen)/u, 'Reinigen'],
    [/(?<!\p{L})(?:controle\p{L}*|inspecteer\p{L}*|inspectie|nakijken)/u, 'Controleren'],
  ]
  if (advice && ACTIONS.includes('Anders')) out.action = 'Anders'
  else for (const [pattern, action] of actions) {
    if (take(pattern, () => { out.action = action })) break
  }

  // Properties: presets from the data file, plus material and brand
  const tags: string[] = []
  for (const tag of ALL_TAGS) {
    const compact = escapeRe(tag.toLowerCase().trim()).replace('wandig', '[\\s-]?wandig').replace(/\\?\s+/g, '\\s+')
    if (!tag.trim()) continue
    if (take(new RegExp(`(?<!\\p{L})${compact}(?:e|en|s)?(?!\\p{L})`, 'u'), () => tags.push(tag))) continue
  }
  // Component and defect: stems of the remaining words against the names and standard defect texts of the data file
  const tokens = wordsOf(rest).map((word) => ({ word, stem: stemWord(word) }))
  const consumed = new Set<number>()
  // Material and brand: names and aliases ("ie ko pal"), then fuzzy matching ("ikopaal")
  const spoken = tokens.map((token) => token.word)
  const materialHit = recognizeItem(spoken, MATERIAL_ITEMS)
  const brandHit = recognizeItem(spoken, BRAND_ITEMS, new Set(materialHit?.indices))
  for (const index of [...(materialHit?.indices ?? []), ...(brandHit?.indices ?? [])]) consumed.add(index)
  const material = materialHit?.item.name ?? ''
  const brand = brandHit?.item.name ?? ''
  if (materialHit) out.recognized.push({ kind: 'Materiaal', name: materialHit.item.name, from: materialHit.from })
  if (brandHit) out.recognized.push({ kind: 'Merk', name: brandHit.item.name, from: brandHit.from })
  // A spoken category ("ballast", "doorvoer") picks the category but does not take part in matching names and defects.
  const matchable = tokens.filter((token, index) => !consumed.has(index) && !CATEGORY_KEYWORDS.some(([pattern]) => pattern.test(token.word)))
  let best: { entry: SpeechEntry; defect: number; defects: { text: string; stems: string[] }[]; score: number } | null = null
  for (const entry of SPEECH_INDEX) {
    const nameHit = new Set(matchable.filter((token) => entry.nameStems.some((stem) => tokenMatches(token, stem))).map((token) => token.stem)).size
    const defects = entry.defects
    const scored = defects.map((defect) => {
      let overlap = 0
      let total = 0
      for (const stem of defect.stems) {
        if (entry.nameStems.some((nameStem) => stemsMatch(stem, nameStem))) continue
        total += stemWeight(stem)
        if (matchable.some((token) => tokenMatches(token, stem))) overlap += stemWeight(stem)
      }
      return { overlap, coverage: total ? overlap / total : 0 }
    })
    const top = scored.reduce((max, item) => (item.overlap > max.overlap || (item.overlap === max.overlap && item.coverage > max.coverage) ? item : max), { overlap: 0, coverage: 0 })
    const winners = scored.flatMap((item, index) => (item.overlap > 0 && item.overlap === top.overlap && item.coverage === top.coverage ? [index] : []))
    // Several equally good defects: do not guess, the inspector picks (the words stay in the note).
    const bestDefect = winners.length === 1 ? winners[0] : -1
    const synHit = matchable.some((token) => synonymHit(entry.component.label, token.word) && !entry.nameStems.some((stem) => tokenMatches(token, stem)))
    if (nameHit === 0 && !synHit && top.overlap < 1.5) continue
    const score = nameHit * 3 + (synHit ? 3 : 0) + top.overlap + (forced === entry.category ? 2 : 0)
    if (!best || score > best.score) best = { entry, defect: bestDefect, defects, score }
  }
  if (best) {
    const chosen = best as { entry: SpeechEntry; defect: number; defects: { text: string; stems: string[] }[] }
    out.category = chosen.entry.category
    out.component = chosen.entry.component.label
    tokens.forEach((token, index) => {
      if (chosen.entry.nameStems.some((stem) => tokenMatches(token, stem)) || synonymHit(chosen.entry.component.label, token.word)) consumed.add(index)
    })
    if (chosen.defect >= 0) {
      const picked = chosen.defects[chosen.defect]
      out.defect = picked.text
      tokens.forEach((token, index) => {
        if (picked.stems.some((stem) => tokenMatches(token, stem))) consumed.add(index)
      })
    }
  } else if (forced) out.category = forced
  tokens.forEach((token, index) => {
    if (CATEGORY_KEYWORDS.some(([pattern]) => pattern.test(token.word))) consumed.add(index)
  })

  // A defect word without a match in the list is never dropped: the check screen asks what to do with it.
  if (!out.defect) {
    const index = tokens.findIndex((token, i) => !consumed.has(i) && DEFECT_WORD.test(token.word))
    if (index >= 0) {
      out.unknownType = tokens[index].word
      consumed.add(index)
    }
  }

  // Measure: fits the component, otherwise it goes to the note
  const extra: string[] = [...extraNotes]
  const kind = out.component ? afmetingOf(out.category, out.component) : (measure as Measure | null)?.kind ?? 'oppervlakte'
  if (measure) {
    const fitted = fitMeasure(kind, measure)
    if (fitted) Object.assign(out, fitted)
    else extra.push(`Maat genoemd: ${measureText(measure)}`)
  }
  if (out.component && !out.size && kind !== 'geen') out.unit = unitForKind(kind)

  const category = categoryOf(out.category)
  if (material) {
    if (category.materials.includes(material)) out.material = material
    else tags.push(material)
  }
  if (brand) {
    if (category.brands.includes(brand)) out.brand = brand
    else tags.push(brand)
  }
  out.tags = tags

  // Everything that remains goes to the note
  const leftovers = tokens.filter((token, index) => !consumed.has(index) && !STOPWORDS.has(token.word)).map((token) => token.word)
  const note = [leftovers.join(' '), ...extra].filter(Boolean).join('. ')
  out.note = note ? note.charAt(0).toUpperCase() + note.slice(1) : ''
  return out
}

applyLists(defaultLists())

// ---------------------------------------------------------------------------------------------
// One recording, several defects: location sentences are dropped, the rest is split per sentence
// ---------------------------------------------------------------------------------------------

export type SpeechContext = { projectName?: string; address?: string; city?: string; places?: string[] }

const KNOWN_PLACES = [
  'Amsterdam', 'Rotterdam', 'Den Haag', "'s-Gravenhage", 'Utrecht', 'Eindhoven', 'Groningen', 'Tilburg', 'Almere', 'Breda', 'Nijmegen', 'Apeldoorn', 'Haarlem', 'Arnhem', 'Enschede',
  'Amersfoort', 'Zaanstad', 'Zaandam', "'s-Hertogenbosch", 'Den Bosch', 'Haarlemmermeer', 'Hoofddorp', 'Zwolle', 'Zoetermeer', 'Leiden', 'Maastricht', 'Dordrecht', 'Ede', 'Alphen aan den Rijn',
  'Alkmaar', 'Emmen', 'Delft', 'Venlo', 'Deventer', 'Sittard', 'Leeuwarden', 'Purmerend', 'Hilversum', 'Heerlen', 'Amstelveen', 'Oss', 'Roosendaal', 'Gouda', 'Hoorn', 'Volendam', 'Edam',
  'Monnickendam', 'Beemster', 'Wormerland', 'Wormer', 'Krommenie', 'Assendelft', 'Westzaan', 'Heerhugowaard', 'Den Helder', 'Schagen', 'Beverwijk', 'IJmuiden', 'Velsen', 'Castricum',
  'Heemskerk', 'Uithoorn', 'Weesp', 'Diemen', 'Naarden', 'Bussum', 'Hoogeveen', 'Lelystad', 'Harderwijk', 'Veenendaal', 'Vlaardingen', 'Schiedam', 'Spijkenisse', 'Capelle aan den IJssel',
]

const STREET = /(?:straat|laan|weg|plein|gracht|singel|dijk|kade|steeg|pad|hof|dreef|plantsoen|boulevard|park)\s+\d+\s?[a-z]?(?![\p{L}\d])/iu
const hasWord = (text: string, term: string) => new RegExp(`(?<![\\p{L}\\d])${escapeRe(term.toLowerCase()).replace(/\s+/g, '\\s+')}(?![\\p{L}\\d])`, 'u').test(text.toLowerCase())

// Removes the project name, address and place from a sentence. A sentence that is only a location (such as
// "VvE Waterland 5 Purmerend") is dropped altogether.
export function stripLocation(sentence: string, ctx: SpeechContext): { text: string; whole: boolean; removed: string[] } {
  const terms = [ctx.projectName, ctx.address, ctx.city, ...(ctx.places ?? []), ...KNOWN_PLACES]
    .map((term) => (term ?? '').trim())
    .filter((term) => term.length >= 3)
    .sort((a, b) => b.length - a.length)
  let text = sentence
  const removed: string[] = []
  for (const term of terms) {
    const pattern = new RegExp(`(?<![\\p{L}\\d])${escapeRe(term).replace(/\s+/g, '\\s+')}(?![\\p{L}\\d])`, 'giu')
    if (pattern.test(text)) {
      text = text.replace(pattern, ' ')
      removed.push(term)
    }
  }
  const words = wordsOf(sentence)
  const defectSignal = words.some((word) => DEFECT_WORD.test(word) || /^(vervang|repar|herstel|reinig|schoonmaak|ontstop|controle|inspect)/u.test(word))
  const rest = text.replace(/[.,;:!?]/g, ' ').replace(/\s+/g, ' ').trim()
  const leading = /^(?:vve|v\.v\.e\.?|stichting|gemeente|school|bedrijfspand|loods)\b/iu.test(sentence.trim())
  const addressLike = /^(?:(?:vve|v\.v\.e\.?|adres|project(?:naam)?|locatie)\s+)?(?:(?:is|op|aan|in|te|bij)\s+)?[\p{L}'’ -]*?\s*\d+\s?[a-z]?$/iu.test(rest) || STREET.test(rest) || /^(?:adres|projectnaam|project|locatie)\b/iu.test(rest)
  const whole = !defectSignal && (removed.length > 0 || leading || STREET.test(sentence)) && (rest === '' || addressLike || leading)
  return { text: rest ? text : '', whole, removed }
}

export function splitSentences(text: string): string[] {
  return text.replace(/\s+/g, ' ').trim().split(/(?<=[.!?;])\s+(?=\S)/u).map((part) => part.trim()).filter(Boolean)
}

export type MultiParse = { items: ParsedSpeech[]; skipped: string[] }

export function parseSpeechMulti(text: string, sections: string[] | null = null, ctx: SpeechContext = {}): MultiParse {
  const units: { text: string; parsed: ParsedSpeech }[] = []
  const skipped: string[] = []
  let prefix = ''
  for (const raw of splitSentences(text)) {
    const stripped = stripLocation(raw, ctx)
    skipped.push(...(stripped.whole ? [raw] : stripped.removed))
    if (stripped.whole) continue
    const joined = `${prefix} ${stripped.text}`.trim()
    if (!joined) continue
    const parsed = parseSpeech(joined, sections)
    if (parsed.component || parsed.defect || parsed.unknownType) {
      units.push({ text: joined, parsed })
      prefix = ''
    } else if (units.length) {
      // Only a measure, action or property: belongs to the defect before it
      const last = units[units.length - 1]
      last.text = `${last.text} ${joined}`
      last.parsed = parseSpeech(last.text, sections)
    } else prefix = joined
  }
  if (prefix) units.push({ text: prefix, parsed: parseSpeech(prefix, sections) })
  const items = units.map((unit) => unit.parsed)
  const section = items.find((item) => item.roofSection)?.roofSection ?? ''
  for (const item of items) if (!item.roofSection) item.roofSection = section
  return { items, skipped }
}
