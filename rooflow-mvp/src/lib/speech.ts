import gebrekenData from '../data/gebreken.json' with { type: 'json' }
import { compactText, levenshtein, recognizeItem, type ListItem } from './recognize.ts'

export type Afmeting = 'lxb' | 'oppervlakte' | 'lengte' | 'geen'

// Lists: defaults from src/data/gebreken.json (copied from "Standaard gebreken Dakheboud.xlsx"), changes are stored
// in localStorage ("Lijsten beheren") and replace the defaults until "Terug naar standaard".
/** measure 'count': the part is counted (Aantal is required, Afmetingen are optional) */
export type ComponentData = {
  name: string; label: string; afmeting: Afmeting; measure?: 'count'; eigenschappen: string[]; gebreken: string[]
  /** Fixed code (BAL-TEG): never changes when the part is renamed */
  code?: string
  /** Fixed code per standard defect text (BAL-TEG-01); moves along when the text is renamed */
  gebrekCodes?: Record<string, string>
  /** Highest defect number ever given, so a code is never used twice */
  defectSeq?: number
}
export type CategoryData = { id: string; name: string; code?: string; materials: string[]; brands: string[]; onderdelen: ComponentData[] }
export type ListCategory = { name: string; code?: string; materialAndBrand: boolean; onderdelen: ComponentData[] }
export type ListsData = { actions: string[]; materials: ListItem[]; brands: ListItem[]; categories: ListCategory[]; /** Choices for "Daktype" in the project details */ roofTypes: string[] }

export function defaultLists(): ListsData {
  const data = gebrekenData as unknown as {
    acties: string[]
    daktypen: string[]
    materialen: { name: string; aliassen: string[] }[]
    merken: { name: string; aliassen: string[] }[]
    categories: { name: string; code?: string; materiaalEnMerk: boolean; onderdelen: ComponentData[] }[]
  }
  const copy = <T,>(value: T): T => JSON.parse(JSON.stringify(value))
  return {
    actions: [...data.acties],
    roofTypes: [...data.daktypen],
    materials: data.materialen.map((item) => ({ name: item.name, aliases: [...item.aliassen] })),
    brands: data.merken.map((item) => ({ name: item.name, aliases: [...item.aliassen] })),
    categories: data.categories.map((category) => ({ name: category.name, code: category.code, materialAndBrand: category.materiaalEnMerk, onderdelen: copy(category.onderdelen) })),
  }
}

export let LISTS: ListsData = defaultLists()
export let CATEGORIES: CategoryData[] = []
export let ACTIONS: string[] = []
export let ROOF_TYPES: string[] = []
export let MATERIAL_ITEMS: ListItem[] = []
export let BRAND_ITEMS: ListItem[] = []

// Makes the lists the active ones for every form and for the speech parser
export function applyLists(lists: ListsData) {
  LISTS = lists
  ROOF_TYPES = lists.roofTypes ?? defaultLists().roofTypes
  MATERIAL_ITEMS = lists.materials
  BRAND_ITEMS = lists.brands
  ACTIONS = lists.actions
  CATEGORIES = lists.categories.map((category) => ({
    id: category.name,
    name: category.name,
    code: category.code,
    materials: category.materialAndBrand ? lists.materials.map((item) => item.name) : [],
    brands: category.materialAndBrand ? lists.brands.map((item) => item.name) : [],
    onderdelen: category.onderdelen,
  }))
  rebuildSpeechIndex()
}

export const DEFAULT_CATEGORY = 'Dakvlak plat'
export const categoryOf = (name: string) => CATEGORIES.find((category) => category.name === name) ?? CATEGORIES[0]
export const componentOf = (category: string, name: string) => categoryOf(category).onderdelen.find((item) => item.label === name || item.name === name)
export const isCountable = (category: string, component: string) => componentOf(category, component)?.measure === 'count'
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

export const EMPTY_DRAFT: Draft = { suggestedType: '', category: DEFAULT_CATEGORY, roofSection: '', component: '', defect: '', action: '', size: '', width: '', unit: '', material: '', brand: '', tags: [], count: '', note: '' }

export const fmtNum = (n: number) => String(n).replace('.', ',')

export const NUM_WORDS: Record<string, string> = {
  nul: '0', één: '1', een: '1', twee: '2', drie: '3', vier: '4', vijf: '5', zes: '6', zeven: '7', acht: '8', negen: '9', tien: '10',
  elf: '11', twaalf: '12', dertien: '13', veertien: '14', vijftien: '15', zestien: '16', zeventien: '17', achttien: '18', negentien: '19',
  twintig: '20', dertig: '30', veertig: '40', vijftig: '50', zestig: '60', zeventig: '70', tachtig: '80', negentig: '90', honderd: '100',
}
export const NUM_WORD_PATTERN = Object.keys(NUM_WORDS).sort((a, b) => b.length - a.length).join('|')

export type Recognition = { kind: 'Merk' | 'Materiaal'; name: string; from: string }
/** A value the check screen offers as a tappable chip */
export type Candidate = { value: string; label: string; category?: string }
export type FieldKey = 'component' | 'defect' | 'action' | 'count' | 'size'
/** Below this a field is not filled in: it stays empty and the best candidates are offered instead */
export const CONFIDENCE_THRESHOLD = 0.8
export type ParsedSpeech = Draft & {
  unknownType: string
  recognized: Recognition[]
  /** the component was named in the text (not only inferred from the defect words) */
  named: boolean
  /** how sure the parser is per field (0-1); a field under CONFIDENCE_THRESHOLD is left empty */
  confidence: Partial<Record<FieldKey, number>>
  /** the best 3 alternatives for a field that is empty or uncertain */
  candidates: Partial<Record<FieldKey, Candidate[]>>
  /** the piece of the transcript this defect was made of */
  source: string
}

export const CATEGORY_KEYWORDS: [RegExp, string][] = [
  [/^ballast/, 'Ballast'],
  [/^doorvoer/, 'Doorvoeren'],
  [/^lood/, 'Loodslabben / loodvervanger'],
  [/^(opgaand|dakrand)/, 'Dakranden / opgaand werk'],
]

export const STOPWORDS = new Set(
  ('de het een is zijn van in op er aan met en te dat die dit deze bij voor door over tot niet ook maar worden wordt werd heeft hebben had moet moeten ' +
    'kan kunnen zou zal naar uit om als dan nog wel geen heel zeer erg veel zo nu ik je we wij hier daar waarbij ongeveer circa ca onder boven rond rondom tegen ' +
    'dus want omdat waar wat hoe sinds plaatselijk komt adviseer adviseren zodat beter toe brengen genoemd maat verder ze tot slot hele daarnaast vertoont vertonen zichtbaar zie zien ziet over').split(' '),
)

// Irregular forms and conjugations that a suffix rule cannot reduce: "gescheurd" -> scheur, "lekt" -> lek.
export const ALIASES: Record<string, string> = {
  losse: 'los', lossen: 'los', losliggen: 'los', losliggend: 'los', loslig: 'los', losliggende: 'los',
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
  [...new Set(wordsOf(text).flatMap((word) => (word.includes('-') ? word.split('-') : [word])).filter((word) => !STOPWORDS.has(word) && /\p{L}/u.test(word) && (word.length >= 3 || ALIASES[word])).map(stemWord))]

// Stems that occur in many standard defect texts say little ("dakbedekking"), so they count less.
export let STEM_DF = new Map<string, number>()
export type SpeechEntry = { category: string; component: ComponentData; nameStems: string[]; defects: { text: string; stems: string[] }[] }
export let SPEECH_INDEX: SpeechEntry[] = []
// Built on first use from the lists (see lexicon()); reset when the lists change
let LEXICON: { terms: { word: string; key: string }[]; known: Set<string> } | null = null
export let ALL_TAGS: string[] = []
export function rebuildSpeechIndex() {
  LEXICON = null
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
export const DEFECT_WORD = /^(scheur|vocht|lek|corros|roest|loszit|vervuil|gat\b|gaten|beschadig|schimmel|rot\b|defect|barst|breuk|verstop)/u

// Spoken synonyms that point to a component: the strongest match per sentence wins, not the first one mentioned.
export const SYNONYMS: { component: RegExp; words: RegExp }[] = [
  { component: /^hemelwaterafvoer/i, words: /^(pluvia\p{L}*|hwa|afvoer\p{L}*|hemelwater\p{L}*|regenpijp\p{L}*)$/u },
  { component: /^tegels$/i, words: /^(stoeptegels?|betontegels?|ballasttegels?|tegels?|tegel)$/u },
  { component: /^grind$/i, words: /^(grind|dakgrind|grindlaag|kiezel\p{L}*)$/u },
  { component: /^randafwerkingsprofielen$/i, words: /^(dakrand\p{L}*|daktrim|monotrim|boeideel|boeidelen|randprofiel\p{L}*|deklijst\p{L}*|afdekker\p{L}*)$/u },
  { component: /^algehele indruk opgaand werk$/i, words: /^(opstand\p{L}*|opgaand\p{L}*)$/u },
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
    // Length x width for a part measured in length: the length goes in Afmetingen
    return { size: dec(m.a), width: '', unit: m.unit === 'cm' ? 'cm' : 'm' }
  }
  if (m.kind === kind) return { size: dec(m.a), width: '', unit: m.unit }
  // A measure that does not match the kind of the part (m for an area, m² for a length) is still the measure: it keeps its own unit
  if (kind === 'lxb') return { size: dec(m.a), width: '', unit: m.unit === 'cm' ? 'cm' : 'm' }
  return { size: dec(m.a), width: '', unit: m.unit }
}

export const measureText = (m: Measure) => (m.kind === 'lxb' ? `${dec(m.a)} × ${dec(m.b ?? '')} ${m.unit}` : `${dec(m.a)} ${m.unit}`)

// Words in many defect texts that say nothing about WHICH defect it is: "liggen" alone is not "liggen los"
const GENERIC_DEFECT_STEMS = new Set(['ligg', 'staan', 'zijn', 'aanwezig', 'zit', 'zitt', 'vertoon', 'geconstateerd', 'constateer', 'plaatselijk', 'duidelijk', 'zichtbaar'])
const LEFTOVER_NOISE = new Set(['dakvlak', 'dak', 'liggen', 'ligt', 'zit', 'zitten', 'zijn', 'losse', 'lossen', 'los'])
const NOUN_FORM = /(?:ing|ingen|vorming|vormingen)$/u
/**
 * Does a spoken word name this component? Stems that are really defect words (vervuil, plooi, scheur) only count in their noun
 * form ("vervuiling", "plooivorming"), so "de afvoer is vervuild" is not about the component Vervuiling. Long names also match
 * with up to 2 typos (Levenshtein), short ones and ordinary words never do.
 */
function nameTokenMatches(token: { word: string; stem: string }, stem: string): boolean {
  if (tokenMatches(token, stem)) return !DEFECT_STEM.test(stem) || NOUN_FORM.test(token.word)
  if (stem.length < 7 || token.stem.length < 7 || STOPWORDS.has(token.word) || DEFECT_WORD.test(token.word)) return false
  if (Math.abs(token.stem.length - stem.length) > 2) return false
  return levenshtein(token.stem, stem) <= 2 && (!DEFECT_STEM.test(stem) || NOUN_FORM.test(token.word))
}

const LOCATIVE_PREPOSITIONS = new Set(['bij', 'naast', 'langs', 'nabij', 'rond', 'rondom', 'tegen'])
const LOCATIVE_FILLERS = new Set(['de', 'het', 'een', 'die', 'dat', 'deze'])

/** Indices of words that only say WHERE ("bij de dakrand", "naast de opstand") */
function locativeIndices(tokens: { word: string }[]): Set<number> {
  const out = new Set<number>()
  tokens.forEach((token, index) => {
    if (!LOCATIVE_PREPOSITIONS.has(token.word)) return
    for (let next = index + 1; next < Math.min(tokens.length, index + 4); next++) {
      out.add(next)
      if (!LOCATIVE_FILLERS.has(tokens[next].word)) break
    }
  })
  return out
}

/** Frequently misheard words: "mud curling", "mat curling", "modcurling", "pimping", "pimpel" ... */
export function normalizeSpoken(text: string): string {
  return text
    // Mudcurling: "met keuring", "moodcurling", "marling", "mud curling", "mutt curling", "mat curling", ...
    .replace(/(?<![\p{L}])met\s+keuring(?![\p{L}])/giu, 'mudcurling')
    .replace(/(?<![\p{L}])(?:mudde|mud|mood|mod|mat|mutt|mut|mad)\s*-?\s*(?:curl|kurl|kerl)\p{L}*/giu, 'mudcurling')
    .replace(/(?<![\p{L}])(?:munt|mond|mont)\s*-?\s*keuring(?![\p{L}])/giu, 'mudcurling')
    .replace(/(?<![\p{L}])marling(?![\p{L}])/giu, 'mudcurling')
    // Pimpling: "pimpelen", "pimpeling", "pimping", "pimpel", "pimple"
    .replace(/(?<![\p{L}])pi?p+[ei]l(?:ing|ling|en)?(?![\p{L}])/giu, 'pimpling')
    .replace(/(?<![\p{L}])pimp\p{L}{0,6}(?:\s+ink\.?|\s+inc\.?)?(?![\p{L}])/giu, 'pimpling')
    // Dakrand: "dak rand" ("de krant" / "klant" only with a measure or defect next to it: see repairSpoken)
    .replace(/(?<![\p{L}])dak\s+rand(?![\p{L}])/giu, 'dakrand')
    // "Naast is er" is a cut-off "Daarnaast is er", not a place ("naast de dakrand")
    .replace(/(?<![\p{L}])naast(?=\s+(?:is|zijn|zit|zitten|ligt|liggen|zie)(?![\p{L}]))/giu, 'daarnaast')
    // Bitumen: "bit endt", "bit ent"
    .replace(/(?<![\p{L}])bit\s+en(?:d)?t(?![\p{L}])/giu, 'bitumen')
    // "losliggen", "los liggend" = "liggen los"
    .replace(/(?<![\p{L}])los\s*ligg\p{L}*/giu, 'liggen los')
}

/** normalizeSpoken plus the phonetic repair of misheard terms: what the parsers use */
export const cleanSpoken = (text: string) => repairSpoken(normalizeSpoken(text))

/** "Dakvlak één", "dakvlak een", "Dakvlak 01" and "dakvlak 1" are the same roof section: compared on this form */
export function sectionKey(name: string): string {
  const stripped = name.toLowerCase().replace(/^\s*dakvlak\s*/u, '').trim()
  const word = NUM_WORDS[stripped]
  return (word ?? stripped).replace(/^0+(?=\d)/, '').replace(/\s+/g, ' ')
}
/** The existing roof section that is the same as `name`, else the name itself (trimmed) */
export function canonicalSection(name: string, sections: string[] | null | undefined): string {
  const trimmed = name.trim()
  return sections?.find((item) => sectionKey(item) === sectionKey(trimmed) && sectionKey(trimmed) !== '') ?? trimmed
}

const SECTION_NAMES = 'noordoost|noordwest|zuidoost|zuidwest|noord|zuid|oost|west|midden|links|rechts|voorkant|achterkant|garage|aanbouw|uitbouw|hoofdgebouw'

/**
 * strict: stepwise and without silent guesses. First the part (sound/fuzzy over all parts), then the defect only among the
 * defects of that part, the action only from the action list, measure and count as numbers. A field with a confidence under
 * CONFIDENCE_THRESHOLD stays empty and gets candidates. Without strict the best guess is kept (used to group clauses).
 */
export function parseSpeech(text: string, sections: string[] | null = null, options: { strict?: boolean } = {}): ParsedSpeech {
  const strict = Boolean(options.strict)
  const out: ParsedSpeech = { ...EMPTY_DRAFT, count: '', unknownType: '', recognized: [], named: false, confidence: {}, candidates: {}, source: '' }
  let blankComponent = false
  const extraNotes: string[] = []
  let rest = cleanSpoken(text).toLowerCase()
  // "dakvlak een/één/twee" is a number here, not the article
  rest = rest.replace(new RegExp(`(?<![\\p{L}])dakvlak\\s+(${NUM_WORD_PATTERN})(?![\\p{L}])`, 'gu'), (_m, word: string) => `dakvlak ${NUM_WORDS[word]}`)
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
  // Only a number, a number word or a real name directly after "dakvlak" ("op het hele dakvlak ongeveer 20 m²" is no roof section)
  const ownNames = (sections ?? []).map(sectionKey).filter((key) => /^\p{L}{3,}$/u.test(key)).map((key) => key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
  take(new RegExp(`dakvlak\\s+(\\d+|[a-z](?![\\p{L}])|${[SECTION_NAMES, ...ownNames].join('|')})(?![\\p{L}\\d])`, 'u'), (m) => {
    const token = m[1]
    const name = `Dakvlak ${/^\p{L}/u.test(token) ? token.charAt(0).toUpperCase() + token.slice(1) : token}`
    out.roofSection = canonicalSection(name, sections)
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

  // A number word or digit right before a named part is its count: "drie tegels", "2 lichtkoepels", "twee losse tegels"
  if (!out.count) {
    const counted = new RegExp(`(?<![\\p{L}\\d])(${NUM_WORD_PATTERN}|\\d+)\\s+(?:([\\p{L}'’-]+)\\s+)?([\\p{L}'’-]+)`, 'gu')
    for (const m of rest.matchAll(counted)) {
      if (!(componentKeyOfWord(m[3]) || (m[2] && componentKeyOfWord(m[2])))) continue
      out.count = NUM_WORDS[m[1]] ?? m[1]
      rest = rest.replace(m[0], m[0].slice(m[1].length).trim() ? ` ${m[0].slice(m[1].length).trim()}` : ' ')
      break
    }
  }

  // Action
  const actions: [RegExp, string][] = [
    [/(?<!\p{L})(?:vervang\p{L}*|(?:nieuw\p{L}*\s+)?(?:plaats|aanbrengen)\p{L}*)/u, 'Vervangen'],
    [/(?<!\p{L})(?:repar\p{L}*|herstel\p{L}*)/u, 'Repareren'],
    [/(?<!\p{L})behandel\p{L}*/u, 'Behandelen'],
    [/(?<!\p{L})(?:reinig\p{L}*|rein(?![\p{L}])|schoonmaak\p{L}*|schoonmaken|ontstop\p{L}*|schoonvegen)/u, 'Reinigen'],
    [/(?<!\p{L})(?:controle\p{L}*|inspecteer\p{L}*|inspectie|nakijken)/u, 'Controleren'],
  ]
  let spokenAction = ''
  if (advice) out.action = 'Anders'
  else for (const [pattern, action] of actions) {
    if (take(pattern, (m) => { out.action = action; spokenAction = m[0] })) break
  }
  // The action only comes from the action list; an action that is not in the list is offered as a chip, never filled in silently
  if (out.action) {
    if (ACTIONS.includes(out.action) && !advice) out.confidence.action = 1
    else {
      const fallback = ACTIONS.includes('Anders') ? 'Anders' : ''
      out.confidence.action = 0.5
      out.candidates.action = fallback ? [{ value: fallback, label: fallback }] : []
      if (strict) {
        if (spokenAction) extraNotes.push(`Actie genoemd: ${spokenAction.trim()}`)
        out.action = ''
      } else out.action = fallback
    }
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
  const allTokens = tokens.filter((token, index) => !consumed.has(index))
  // A component that is only named as a place ("... bij de dakrand") counts less than the part the clause is about
  const where = locativeIndices(tokens)
  const isNamedBy = (entry: SpeechEntry, token: { word: string; stem: string }) => entry.nameStems.some((stem) => nameTokenMatches(token, stem))
  const isSynonymFor = (entry: SpeechEntry, token: { word: string; stem: string }) => synonymHit(entry.component.label, token.word) && !isNamedBy(entry, token)
  const subjects = matchable.filter((token) => !where.has(tokens.indexOf(token)))
  const aboutAnother = SPEECH_INDEX.some((entry) => subjects.some((token) => isNamedBy(entry, token)) || tokens.some((token, index) => !consumed.has(index) && !where.has(index) && isSynonymFor(entry, token)))
  const namedPool = aboutAnother ? subjects : matchable
  let best: { entry: SpeechEntry; defect: number; defects: { text: string; stems: string[] }[]; score: number; named: boolean } | null = null
  type Ranked = { entry: SpeechEntry; score: number; hit: boolean; exact: boolean; scored: { overlap: number; coverage: number }[] }
  const ranked: Ranked[] = []
  for (const entry of SPEECH_INDEX) {
    const nameHit = new Set(namedPool.filter((token) => isNamedBy(entry, token)).map((token) => token.stem)).size
    const defects = entry.defects
    const scored = defects.map((defect) => {
      let overlap = 0
      let total = 0
      for (const stem of defect.stems) {
        if (entry.nameStems.some((nameStem) => stemsMatch(stem, nameStem)) || GENERIC_DEFECT_STEMS.has(stem)) continue
        total += stemWeight(stem)
        if (allTokens.some((token) => tokenMatches(token, stem))) overlap += stemWeight(stem)
      }
      return { overlap, coverage: total ? overlap / total : 0 }
    })
    const top = scored.reduce((max, item) => (item.overlap > max.overlap || (item.overlap === max.overlap && item.coverage > max.coverage) ? item : max), { overlap: 0, coverage: 0 })
    const winners = scored.flatMap((item, index) => (item.overlap > 0 && item.overlap === top.overlap && item.coverage === top.coverage ? [index] : []))
    // Several equally good defects: do not guess, the inspector picks (the words stay in the note).
    const bestDefect = winners.length === 1 ? winners[0] : -1
    const synHit = tokens.some((token, index) => !consumed.has(index) && (!aboutAnother || !where.has(index)) && isSynonymFor(entry, token))
    if (nameHit === 0 && !synHit && top.overlap < 1.5) continue
    // A measure in metres fits a part measured in metres: Plooivorming "4 m" is the one along the roof edge, "5 m²" the one on the roof
    const measureKind = (measure as Measure | null)?.kind
    const kindBonus = measureKind && (measureKind === entry.component.afmeting || (measureKind === 'lxb' && entry.component.afmeting === 'oppervlakte')) ? (measureKind === entry.component.afmeting ? 2.5 : 1.5) : 0
    const score = nameHit * 3 + (synHit ? 3 : 0) + top.overlap + (forced === entry.category ? 2 : 0) + ((nameHit > 0 || synHit) ? kindBonus : 0)
    const exact = synHit || namedPool.some((token) => entry.nameStems.some((stem) => tokenMatches(token, stem)))
    ranked.push({ entry, score, hit: nameHit > 0 || synHit, exact, scored })
    if (!best || score > best.score) best = { entry, defect: bestDefect, defects, score, named: nameHit > 0 || synHit }
  }
  ranked.sort((a, b) => b.score - a.score)
  if (best) {
    const chosen = best as { entry: SpeechEntry; defect: number; defects: { text: string; stems: string[] }[]; named: boolean }
    out.named = chosen.named
    out.category = chosen.entry.category
    out.component = chosen.entry.component.label
    tokens.forEach((token, index) => {
      if (chosen.entry.nameStems.some((stem) => nameTokenMatches(token, stem)) || synonymHit(chosen.entry.component.label, token.word)) consumed.add(index)
    })
    // Confidence of the part: named by its name or a synonym = sure; only inferred from defect words = not sure;
    // an equally good runner-up (e.g. Plooivorming on the roof or along the roof edge) = not sure
    const top = ranked[0]
    // A part that is really a defect type (Scheurvorming, Plooivorming) does not make a physical part (Lichtkoepels) uncertain
    const defectLike = (item: Ranked) => item.entry.nameStems.some((stem) => DEFECT_STEM.test(stem))
    const second = ranked.find((item) => item !== top && (item.hit || item.score >= 1.5) && !(defectLike(item) && top && !defectLike(top)))
    let componentConfidence = chosen.named ? (top?.exact ? 0.95 : 0.85) : 0.55
    if (second && top && top.score - second.score < 1.5) componentConfidence = Math.min(componentConfidence, 0.7)
    out.confidence.component = componentConfidence
    out.candidates.component = ranked.filter((item) => item.hit || item.score >= 1.5).slice(0, 3).map((item) => ({ value: item.entry.component.label, label: item.entry.component.label, category: item.entry.category }))
    if (strict && componentConfidence < CONFIDENCE_THRESHOLD) blankComponent = true
    // The defect only among the defects of this part; the confidence follows how much of the defect text was said
    const ownRank = top?.entry === chosen.entry ? top : ranked.find((item) => item.entry === chosen.entry)
    if (ownRank) {
      const order = ownRank.scored.map((item, index) => ({ item, index })).filter(({ item }) => item.overlap > 0).sort((a, b) => b.item.overlap - a.item.overlap || b.item.coverage - a.item.coverage)
      out.candidates.defect = order.slice(0, 3).map(({ index }) => ({ value: chosen.defects[index].text, label: chosen.defects[index].text }))
      if (chosen.defect >= 0) {
        const hit = ownRank.scored[chosen.defect]
        out.confidence.defect = Math.min(1, 0.35 + 0.65 * hit.coverage + (hit.overlap >= 2 ? 0.05 : 0))
      } else out.confidence.defect = order.length ? 0.4 : 0
    }
    if (strict && (chosen.defect < 0 || (out.confidence.defect ?? 1) < CONFIDENCE_THRESHOLD) && out.candidates.defect?.length) {
      // The words are in the offered candidates and in the "source" line: they do not need to be repeated in the note
      const stems = new Set(out.candidates.defect.flatMap((candidate) => chosen.defects.find((entry) => entry.text === candidate.value)?.stems ?? []))
      tokens.forEach((token, index) => { if ([...stems].some((stem) => tokenMatches(token, stem) && !GENERIC_DEFECT_STEMS.has(stem))) consumed.add(index) })
    }
    if (chosen.defect >= 0 && !(strict && (out.confidence.defect ?? 1) < CONFIDENCE_THRESHOLD)) {
      const picked = chosen.defects[chosen.defect]
      out.defect = picked.text
      tokens.forEach((token, index) => {
        if (picked.stems.some((stem) => tokenMatches(token, stem))) consumed.add(index)
      })
    }
  } else {
    out.confidence.component = 0
    if (forced) out.category = forced
  }
  tokens.forEach((token, index) => {
    if (CATEGORY_KEYWORDS.some(([pattern]) => pattern.test(token.word))) consumed.add(index)
  })

  // A defect word without a match in the list is never dropped: the check screen asks what to do with it.
  if (!out.defect) {
    const index = tokens.findIndex((token, i) => !consumed.has(i) && DEFECT_WORD.test(token.word))
    if (index >= 0 && !(strict && out.candidates.defect?.length)) {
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
  if (out.count) out.confidence.count = 1
  if (out.size) out.confidence.size = 1
  if (blankComponent) {
    // Not sure which part it is: empty, with the best candidates as chips (the category stays at what was said or the default)
    out.component = ''
    out.defect = ''
    out.category = forced ?? DEFAULT_CATEGORY
    if (!out.size) out.unit = ''
  }
  const leftovers = tokens.filter((token, index) => !consumed.has(index) && !STOPWORDS.has(token.word) && !LEFTOVER_NOISE.has(token.word)).map((token) => token.word)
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
  'Duivendrecht', 'Ouderkerk aan de Amstel', 'Landsmeer', 'Oostzaan', 'Badhoevedorp',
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

const CLAUSE_SPLIT = /,(?!\d)|(?<!\d),|;|\s+(?:en|maar|daarnaast|verder|tevens|ook)\s+(?:ook\s+)?/giu

// Components that are really defect types (plooivorming, scheurvorming, ...): their words do not start a new clause
const DEFECT_STEM = /^(scheur|plooi|blaas|craquel|mudcurl|pimpl|krimp|veroud|vervuil|loszit|uitzak|capillair|bevestig)/u
const GENERIC_STEMS = new Set(['algehel', 'indruk', 'opgaand', 'werk', 'afdichting', 'kitwerk', 'veroudering', 'vloeibar'])
const DETERMINERS = new Set(['de', 'het', 'een', 'die', 'dat', 'deze', 'dit', 'er', 'is', 'ook', 'nog'])

/** The component a single spoken word points at ("tegels", "dakrand", "lichtkoepel", "afvoer"), or '' */
function componentKeyOfWord(word: string): string {
  const parts = word.toLowerCase().split('-').filter(Boolean)
  let found = ''
  for (const entry of SPEECH_INDEX) {
    const key = `${entry.category}|${entry.component.label}`
    const exact = parts.some((part) => synonymHit(entry.component.label, part))
    const named = !exact && parts.some((part) => !DEFECT_WORD.test(part) && entry.nameStems.some((stem) => !GENERIC_STEMS.has(stem) && !DEFECT_STEM.test(stem) && stem.length >= 5 && (stemWord(part) === stem || (part.length >= 5 && tokenMatches({ word: part, stem: stemWord(part) }, stem)))))
    if (exact) return key
    if (named && !found) found = key
  }
  return found
}

/**
 * iOS dictation has no punctuation: a clause also starts at every newly named component
 * ("de tegels liggen los moeten vervangen worden drie stuks dakrand is beschadigd ..." = two clauses).
 */
function splitAtComponents(clause: string): string[] {
  const words = clause.split(' ').filter(Boolean)
  const starts: { index: number; key: string }[] = []
  words.forEach((word, index) => {
    const key = componentKeyOfWord(word.replace(/[.,;:!?]+$/g, ''))
    // "los naast de dakrand": a part that only says where it is does not start a new defect
    let before = index - 1
    while (before >= 0 && LOCATIVE_FILLERS.has(words[before].toLowerCase())) before--
    if (starts.length && before >= 0 && LOCATIVE_PREPOSITIONS.has(words[before].toLowerCase())) return
    if (key && key !== starts[starts.length - 1]?.key) starts.push({ index, key })
  })
  if (starts.length < 2) return [clause]
  // A determiner just before the component belongs to it ("de dakrand")
  const bounds = starts.map(({ index }) => {
    const floor = starts.filter((s) => s.index < index).pop()?.index ?? -1
    const isNumber = (word: string) => Boolean(NUM_WORDS[word.toLowerCase()]) || /^\d+$/.test(word)
    let at = index
    // "de", "twaalf", "twee losse": determiners, a count and one adjective after the count belong to the part they precede
    if (at - 2 > floor && isNumber(words[at - 2]) && !DETERMINERS.has(words[at - 1].toLowerCase()) && !/^(?:stuks?|keer|meter|m|cm|centimeters?|vierkante|bij|x)$/iu.test(words[at - 1])) at -= 2
    // a count that is followed by a unit word ("drie stuks") belongs to the previous part
    if (at === index && /^(?:stuks?|keer)$/iu.test(words[at - 1] ?? '')) return at
    while (at - 1 > floor && (DETERMINERS.has(words[at - 1].toLowerCase()) || isNumber(words[at - 1]))) at--
    return at
  })
  const pieces: string[] = []
  bounds.forEach((from, i) => pieces.push(words.slice(i === 0 ? 0 : from, i + 1 < bounds.length ? bounds[i + 1] : words.length).join(' ')))
  return pieces
}

const ACTION_WORD = /^(?:repar\p{L}*|gerepareerd|vervang\p{L}*|vervangen|reinig\p{L}*|rein|gereinigd|behandel\p{L}*|controleer\p{L}*|herstel\p{L}*|ontstop\p{L}*|schoonmaak\p{L}*)$/u
const CONNECTORS = new Set(['daarnaast', 'verder', 'vervolgens', 'bovendien', 'tevens', 'ook', 'daarna', 'tenslotte', 'eveneens'])
const ACTION_TAIL = new Set(['worden', 'wordt', 'moeten', 'moet', 'te', 'zullen', 'zal', 'dient', 'dienen'])

/**
 * Dictation often has no punctuation: after an action word (repareren, vervangen, reinigen, behandelen, controleren) the
 * next defect begins. "worden" and "drie stuks" right after the action still belong to the defect before it.
 * Only used when the text has two or more actions.
 */
function splitAtActions(sentence: string): { text: string; own: boolean }[] {
  const words = sentence.split(' ').filter(Boolean)
  // own: a second defect after a measure, a defect by itself even when no part is named in it
  const pieces: { text: string; own: boolean }[] = []
  let own = false
  const push = (text: string, nextOwn = false) => { pieces.push({ text, own }); own = nextOwn }
  const isDefectWord = (raw: string) => {
    const w = raw.replace(/[.,;:!?]+$/, '').toLowerCase()
    return DEFECT_WORD.test(w) || DEFECT_WORD.test(stemWord(w)) || DEFECT_STEM.test(w) || stemWord(w) === 'los'
  }
  let from = 0
  let actions = 0
  for (let i = 0; i < words.length; i++) {
    // The speaker forgot an action: a connector ("daarnaast", "verder", "tot slot") also starts the next defect
    const word = words[i].toLowerCase().replace(/[.,;:!?]+$/, '')
    const connector = CONNECTORS.has(word) || (word === 'tot' && (words[i + 1] ?? '').toLowerCase() === 'slot')
    if (connector && i > from && i > 0 && !ACTION_WORD.test((words[i - 1] ?? '').toLowerCase())) {
      const before = words.slice(from, i).join(' ')
      // only when there is something in front that is not itself already finished by an action
      if (before.trim()) { push(before); from = i; actions += 0.5 }
    }
    // The end of a measure ("vijf vierkante meter", "6 m") followed by another part or a defect word: the next defect begins
    if (/^(?:meter|m|m²|m2|cm|centimeters?)$/iu.test(word) && i > from && (/^\d/.test(words[i - 1] ?? '') || /^vierkante$/iu.test(words[i - 1] ?? '') || NUM_WORDS[(words[i - 1] ?? '').toLowerCase()])) {
      const here = words.slice(from, i).map((w) => componentKeyOfWord(w.replace(/[.,;:!?]+$/, ''))).find(Boolean) ?? ''
      // "6 m beschadigd" describes the same defect; only a SECOND defect word after the measure is a new one
      const hasDefect = words.slice(from, i).some(isDefectWord)
      let next: 'part' | 'defect' | '' = ''
      let joined = false
      for (let k = i + 1; k < Math.min(words.length, i + 6); k++) {
        const w = words[k].replace(/[.,;:!?]+$/, '').toLowerCase()
        if (LOCATIVE_PREPOSITIONS.has(w) || ACTION_WORD.test(w)) break
        if (w === 'en') joined = true
        const key = componentKeyOfWord(w)
        if (key) { if (key !== here && (here || hasDefect)) next = 'part'; break }
        if (isDefectWord(w)) { if (hasDefect && !joined) next = 'defect'; break }
      }
      if (next) {
        push(words.slice(from, i + 1).join(' '), next === 'defect')
        from = i + 1
        actions += 1
        continue
      }
    }
    if (!ACTION_WORD.test(words[i].toLowerCase().replace(/[.,;:!?]+$/, ''))) continue
    let end = i + 1
    while (end < words.length && ACTION_TAIL.has(words[end].toLowerCase())) end++
    if (end + 1 < words.length && (NUM_WORDS[words[end].toLowerCase()] || /^\d+$/.test(words[end])) && /^(?:stuks?|keer)$/iu.test(words[end + 1])) end += 2
    actions++
    push(words.slice(from, end).join(' '))
    from = end
    i = end - 1
  }
  if (from < words.length) push(words.slice(from).join(' '))
  return actions >= 2 ? pieces.filter((piece) => piece.text) : [{ text: sentence, own: false }]
}

/** Groups the clauses of one sentence per named component. One group = the sentence is about one part. */
function clauseGroups(sentence: string, sections: string[] | null): string[] {
  // Several actions: every piece up to an action is its own defect, whatever else is named in it ("... bij de dakrand ...")
  const byAction = splitAtActions(sentence)
  if (byAction.length >= 2) {
    const groups: string[] = []
    let leading = ''
    for (const { text: piece, own } of byAction) {
      const parsed = parseSpeech(piece, sections)
      if ((parsed.named && parsed.component) || own) { groups.push(`${leading} ${piece}`.trim()); leading = '' }
      else if (groups.length) groups[groups.length - 1] = `${groups[groups.length - 1]} ${piece}`
      else leading = `${leading} ${piece}`.trim()
    }
    return groups.length > 1 ? groups : [sentence]
  }
  const clauses = sentence.split(CLAUSE_SPLIT).map((part) => part?.trim()).filter(Boolean).flatMap(splitAtComponents)
  if (clauses.length < 2) return [sentence]
  const groups: { text: string; component: string }[] = []
  let leading = ''
  for (const clause of clauses) {
    const parsed = parseSpeech(clause, sections)
    if (parsed.named && parsed.component) {
      const last = groups[groups.length - 1]
      if (last && last.component === parsed.component) last.text = `${last.text} ${clause}`
      else groups.push({ text: `${leading} ${clause}`.trim(), component: parsed.component })
      leading = ''
    } else if (groups.length) groups[groups.length - 1].text = `${groups[groups.length - 1].text} ${clause}`
    else leading = `${leading} ${clause}`.trim()
  }
  return groups.length > 1 ? groups.map((group) => group.text) : [sentence]
}

/** The same component with the same defect twice in one recording is one defect. */
function mergeIdentical(items: ParsedSpeech[]): ParsedSpeech[] {
  const out: ParsedSpeech[] = []
  for (const item of items) {
    // Identical = same part, same defect, same action, count and measure (a second "tegels" with another count is another defect)
    const keyOf = (value: ParsedSpeech) => `${value.category}|${value.component}|${value.defect || value.unknownType}|${value.action}|${value.count}|${value.size}|${value.width}|${value.unit}`.toLowerCase()
    const key = item.component && (item.defect || item.unknownType) ? keyOf(item) : ''
    const same = key ? out.find((other) => keyOf(other) === key) : undefined
    if (!same) { out.push(item); continue }
    same.count = String(Math.max(Number(same.count) || 1, Number(item.count) || 1))
    if (!same.size && item.size) Object.assign(same, { size: item.size, width: item.width, unit: item.unit })
    same.action ||= item.action
    same.tags = [...new Set([...same.tags, ...item.tags])]
    same.note = [...new Set([same.note, item.note].filter(Boolean))].join('. ')
  }
  return out
}

export type MultiParse = { items: ParsedSpeech[]; skipped: string[] }

export function parseSpeechMulti(rawText: string, sections: string[] | null = null, ctx: SpeechContext = {}): MultiParse {
  const text = cleanSpoken(rawText)
  const units: { text: string; parsed: ParsedSpeech }[] = []
  const skipped: string[] = []
  let prefix = ''
  for (const raw of splitSentences(text)) {
    const stripped = stripLocation(raw, ctx)
    skipped.push(...(stripped.whole ? [raw] : stripped.removed))
    if (stripped.whole) continue
    const joined = `${prefix} ${stripped.text}`.trim()
    if (!joined) continue
    // A sentence can talk about several parts ("de tegels liggen los en de dakrand is beschadigd"): every clause that
    // NAMES a different component starts its own defect; other clauses (action, measure, count) belong to the one before.
    const groups = clauseGroups(joined, sections)
    if (groups.length > 1) {
      for (const group of groups) units.push({ text: group, parsed: parseSpeech(group, sections) })
      prefix = ''
      continue
    }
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
  // The final result is strict: no silent guesses, with candidates and the piece of text each defect came from
  const items = mergeIdentical(units.map((unit) => ({ ...parseSpeech(unit.text, sections, { strict: true }), source: unit.text })))
  // No action was said: the action stays empty and is marked "Controleer"
  for (const item of items) if (!item.action && item.confidence.action === undefined) item.confidence.action = 0
  const section = items.find((item) => item.roofSection)?.roofSection ?? ''
  for (const item of items) if (!item.roofSection) item.roofSection = section
  return { items, skipped }
}


// ---------------------------------------------------------------------------------------------
// Project details from speech ("Nieuw project voor VvE De Linde Kerkstraat 12 in Purmerend ...")
// ---------------------------------------------------------------------------------------------

export type ProjectDraft = {
  name: string
  client: string
  address: string
  city: string
  contact: string
  phone: string
  roofType: string
  area: string
  /** RGS+ number (optional) */
  rgsReference: string
  notes: string
}
export const EMPTY_PROJECT_DRAFT: ProjectDraft = { name: '', client: '', address: '', city: '', contact: '', phone: '', roofType: '', area: '', rgsReference: '', notes: '' }

const STREET_SUFFIX = 'straat|weg|laan|plein|kade|gracht|dijk|singel|hof|pad|steeg|plantsoen|park|dreef|baan|boulevard'
const NAME_PARTICLES = new Set(['van', 'der', 'den', 'ter', 'ten', 'aan', 'op', 'het', 'en'])
const capitalize = (word: string) => (word ? word.charAt(0).toUpperCase() + word.slice(1) : word)

/** "VVV E", "V V E", "vve", "v.v.e." -> "VvE" */
const ROOF_MATCHERS: [RegExp, string][] = [
  [/(?<![\p{L}])(?:bitumen|bitumineus|bitumineuze)(?![\p{L}])/u, 'Bitumen'],
  [/(?<![\p{L}])epdm(?![\p{L}])/u, 'EPDM'],
  [/(?<![\p{L}])pvc(?![\p{L}])/u, 'PVC'],
  [/(?<![\p{L}])tpo(?![\p{L}])/u, 'TPO'],
  [/(?<![\p{L}])(?:pannen|pannendak|dakpannen|schuin(?:e)?\s*dak)(?![\p{L}])/u, 'Pannendak'],
  [/(?<![\p{L}])(?:leien|leidak|lei)(?![\p{L}])/u, 'Leien'],
  [/(?<![\p{L}])(?:zink|zinken|zinkdak)(?![\p{L}])/u, 'Zink'],
  [/(?<![\p{L}])(?:groen\s*dak|groendak|sedum|sedumdak|begroeid)(?![\p{L}])/u, 'Groendak'],
]
/** The first roof type named in the text that exists in the (managed) list; '' when none */
export function pickRoofType(text: string): string {
  const lower = text.toLowerCase()
  const hits = ROOF_MATCHERS.map(([pattern, label]) => ({ label, index: lower.search(pattern) })).filter((hit) => hit.index >= 0).sort((a, b) => a.index - b.index)
  for (const hit of hits) {
    const option = ROOF_TYPES.find((item) => item.toLowerCase() === hit.label.toLowerCase())
    if (option) return option
  }
  return ''
}

export const normalizeVve = (text: string) => text.replace(/(?<![\p{L}\d])v\s*\.?\s*v\s*\.?\s*(?:v\s*\.?\s*)?e(?:\.(?=\s))?(?![\p{L}\d])/giu, 'VvE')

function titleName(text: string): string {
  return text.split(' ').filter(Boolean).map((word, index) => (word === 'VvE' || (index === 0 && /^(?:vv|vve)$/i.test(word)) ? 'VvE' : index > 0 && NAME_PARTICLES.has(word.toLowerCase()) ? word.toLowerCase() : capitalize(word))).join(' ')
}

export function formatPhone(digits: string): string {
  const d = digits.replace(/\D/g, '')
  if (d.startsWith('06') && d.length === 10) return `06 ${d.slice(2).match(/\d{2}/g)!.join(' ')}`
  if (d.length === 10) return `${d.slice(0, 3)} ${d.slice(3, 6)} ${d.slice(6, 8)} ${d.slice(8)}`
  return digits.trim()
}

type ProjectLabel = 'name' | 'client' | 'address' | 'city' | 'contact' | 'phone' | 'roofType' | 'area' | 'rgs' | 'notes'
// Spoken field labels, also written as loose words ("object naam", "dak type"). Longest variant first.
const PROJECT_LABELS: [ProjectLabel, string][] = [
  ['rgs', "rgs\\s*(?:\\+|plus(?![\\p{L}]))?\\s*-?\\s*(?:(?:object\\s*-?\\s*naam|object|naam|nummer|nr\\.?|referentie|code)(?![\\p{L}]))?"],
  ['rgs', 'object\\s*-?\\s*naam'],
  ['name', 'project\\s*-?\\s*naam'],
  ['client', 'opdracht\\s*-?\\s*gever|klant(?:\\s*-?\\s*naam)?'],
  ['address', 'adres'],
  ['city', '(?<!in\\s)(?:woon)?plaats(?:naam)?'],
  ['contact', 'contact(?:\\s*-?\\s*persoon)?'],
  ['phone', 'telefoon(?:\\s*-?\\s*nummer)?'],
  ['roofType', 'dak\\s*-?\\s*type|type\\s+dak'],
  ['area', 'oppervlakte?'],
  ['notes', 'notities?|opmerking(?:en)?'],
]
const LABEL_RE = new RegExp(PROJECT_LABELS.map(([, source], index) => `(?<l${index}>(?<![\\p{L}\\d])(?:${source})(?![\\p{L}\\d]))`).join('|'), 'giu')
const LABEL_LINK = /^[\s:.,;+-]*(?:(?:is|zijn|heet|luidt)(?![\p{L}])\s*)?/iu

/**
 * Cuts the text at every field label: a label always ends the field before it, with or without punctuation or a capital.
 * lead = everything before the first label.
 */
function projectSegments(text: string): { lead: string; segments: { label: ProjectLabel; value: string }[] } {
  const marks = [...text.matchAll(LABEL_RE)].map((match) => {
    const index = PROJECT_LABELS.findIndex((_, i) => match.groups?.[`l${i}`] !== undefined)
    return { label: PROJECT_LABELS[index][0], start: match.index, end: match.index + match[0].length }
  })
  // "dak <word>" is short for "daktype <word>", once another field or the address was said; not "het dak", "TPO dak", "dak 400 m²"
  for (const match of text.matchAll(/(?<![\p{L}\d-])dak\s+(?:(?:is|van)\s+)?(?=\p{L})/giu)) {
    const previous = marks.filter((mark) => mark.start < match.index).sort((a, b) => b.start - a.start)[0]
    const lead = text.slice(0, match.index)
    const wordBefore = lead.trim().split(' ').pop() ?? ''
    const next = text.slice(match.index + match[0].length)
    if (marks.some((mark) => mark.start <= match.index && match.index < mark.end) || previous?.label === 'notes') continue
    if (!(previous && previous.label !== 'name') && !STREET.test(lead)) continue
    if (/^(?:het|een|de|op|van|plat|platte|hellend|schuin|schuine|groen)$/iu.test(wordBefore) || ROOF_MATCHERS.some(([pattern]) => pattern.test(wordBefore.toLowerCase()))) continue
    if (/^(?:en|met|in|te|bij|op|vierkante|meter)(?![\p{L}])/iu.test(next) || marks.some((mark) => mark.start === match.index + match[0].length)) continue
    marks.push({ label: 'roofType', start: match.index, end: match.index + match[0].length })
  }
  marks.sort((a, b) => a.start - b.start)
  return {
    lead: text.slice(0, marks[0]?.start ?? text.length).trim(),
    segments: marks.map((mark, i) => ({ label: mark.label, value: text.slice(mark.end, marks[i + 1]?.start ?? text.length).replace(LABEL_LINK, '').trim() })),
  }
}

/** "sander de boer" -> "Sander de Boer" */
const personName = (text: string) => text.split(' ').map((word) => (/^(?:van|de|der|den|ten|ter|het|'t)$/iu.test(word) ? word.toLowerCase() : capitalize(word))).join(' ')

const trimEnds = (text: string) => text.replace(/^[\s.,;:]+|[\s,;:.]+$/g, '')

export type ProjectParse = {
  draft: ProjectDraft
  /** Set when a roof type was said that is not in the list: the field stays empty, these are the nearest options */
  roofTypeCandidates: string[] | null
}

export const parseProjectSpeech = (text: string): ProjectDraft => parseProjectDetailed(text).draft

export function parseProjectDetailed(text: string): ProjectParse {
  const out: ProjectDraft = { ...EMPTY_PROJECT_DRAFT }
  let roofTypeCandidates: string[] | null = null
  let original = normalizeVve(text.replace(/\s+/g, ' ').trim())
  original = original.replace(new RegExp(`(?<!\\p{L})(${NUM_WORD_PATTERN})\\s+komma\\s+(${NUM_WORD_PATTERN})(?!\\p{L})`, 'gu'), (_m, a: string, b: string) => `${NUM_WORDS[a.toLowerCase()]},${NUM_WORDS[b.toLowerCase()]}`)

  const { lead: rawLead, segments } = projectSegments(original)
  // 10 digits, spaces or dashes allowed: taken out first, so it does not end up in the area or the address
  const takePhone = (value: string) => value.replace(/(?<![\d,.])0\d(?:[\s-]?\d){8}(?!\d)/, (match) => {
    if (!out.phone) out.phone = formatPhone(match)
    return ' '
  }).replace(/\s+/g, ' ').trim()

  const stopWords = '(?=[,.;]|\\s+(?:aan|op|in|te|bij|met|dak|bitumen|epdm|pvc|tpo|is|heeft)(?![\\p{L}])|\\s+\\d|$)'
  const upToStop = (value: string) => trimEnds(value.match(new RegExp(`^[\\p{L}0-9&'’ -]+?${stopWords}`, 'iu'))?.[0] ?? '')
  // What a label does not use itself ("contactpersoon Jan Bakker 400 vierkante meter") is still searched for the other fields
  const rest: string[] = []
  let addressValue = ''
  let cityValue = ''
  let lead = takePhone(rawLead)

  for (const { label, value: spoken } of segments) {
    if (label === 'notes') {
      out.notes = [out.notes, capitalize(trimEnds(spoken))].filter(Boolean).join('. ')
      continue
    }
    const value = takePhone(spoken)
    if (label === 'name') lead = `voor ${value}`
    else if (label === 'address') addressValue ||= value
    else if (label === 'city') cityValue ||= value
    else if (label === 'client') {
      const client = upToStop(value)
      out.client ||= titleName(client)
      rest.push(value.slice(client.length))
    } else if (label === 'contact') {
      const person = value.match(/^(?:(?:mevrouw|meneer|de heer)\s+)?[\p{L}'’-]+(?:\s(?:van|de|der|den|ten|ter|het|'t)(?![\p{L}])){0,3}(?:\s[\p{L}'’-]+)?/iu)?.[0] ?? ''
      const words = person.split(' ')
      if (words.length > 1 && (/^(?:in|te|en|met|bij|op)$/iu.test(words[words.length - 1]) || pickRoofType(words[words.length - 1]))) words.pop()
      out.contact ||= personName(words.join(' '))
      rest.push(value.slice(words.join(' ').length))
    } else if (label === 'rgs') {
      const words = value.split(' ').filter(Boolean)
      let used = 0
      while (used < words.length) {
        const clean = words[used].replace(/[.,;]+$/, '')
        // a number followed by a unit is the area, not part of the name
        if (/^\d+(?:[.,]\d+)?$/.test(clean) && /^(?:vierkante|m²|m2|m|meter|cm|stuks?)$/iu.test((words[used + 1] ?? '').replace(/[.,;]+$/, ''))) break
        if (/^(?:in|te|voor)$/iu.test(clean)) break
        used++
        if (/[.,;]$/.test(words[used - 1])) break
      }
      out.rgsReference ||= capitalize(trimEnds(words.slice(0, used).join(' ')))
      rest.push(words.slice(used).join(' '))
    } else if (label === 'roofType') {
      const [first = ''] = value.split(/[\s.,;]+/)
      const heard = normalizeSpoken(value)
      const listed = ROOF_TYPES.find((type) => heard.toLowerCase() === type.toLowerCase() || heard.toLowerCase().startsWith(`${type.toLowerCase()} `))
      out.roofType ||= listed ?? pickRoofType(heard)
      if (!out.roofType) {
        // Said, but not in the list: never a guess, the nearest options by sound are offered
        const key = phoneticKey(first)
        roofTypeCandidates = ROOF_TYPES.map((type) => ({ type, distance: levenshtein(key, phoneticKey(type)) / Math.max(key.length, phoneticKey(type).length, 1) }))
          .sort((a, b) => a.distance - b.distance).slice(0, 3).map(({ type }) => type)
      }
      rest.push(value.slice(first.length))
    } else if (label === 'area') {
      const area = value.match(/^(?:(?:van|ongeveer|circa|ca\.?|het|dak)\s+)*(\d+(?:[.,]\d+)*)/iu)
      if (area) out.area ||= area[1]
      rest.push(area ? value.slice(area[0].length) : value)
    } else rest.push(value)
  }
  if (out.roofType) roofTypeCandidates = null

  // Address: the word before the house number that ends in a street suffix, plus number (and addition)
  const streetRe = new RegExp(`(?<![\\p{L}'’-])([\\p{L}'’-]*?(?:${STREET_SUFFIX}))\\s+(\\d+)(?:\\s?-?\\s?([a-zA-Z]|\\d+)(?![\\p{L}\\d]))?(?![\\d,.]*\\s*(?:m²|m2|vierkante|meter|cm|m(?![\\p{L}])))`, 'iu')
  const addressSource = addressValue || lead
  const street = addressSource.match(streetRe)
  let before = ''
  let after = addressSource
  if (street && street.index !== undefined) {
    // With the label everything in front of the street word belongs to the street ("adres Eerste Dorpsstraat 5")
    const prefix = addressValue ? trimEnds(addressSource.slice(0, street.index)) : ''
    out.address = `${titleName(`${prefix} ${street[1]}`.trim())} ${street[2]}${street[3] ? (/\d/.test(street[3]) ? `-${street[3]}` : street[3].toLowerCase()) : ''}`
    before = addressValue ? '' : lead.slice(0, street.index).trim()
    after = addressSource.slice(street.index + street[0].length).trim()
  } else if (addressValue) {
    const explicit = addressValue.match(/^[^,.]+?(?=\s+(?:in|te)(?![\p{L}])|[,.]|$)/iu)?.[0] ?? ''
    out.address = titleName(explicit)
    after = trimEnds(addressValue.slice(explicit.length))
  }

  // Name: what was said before the street or the first label, after "voor" / "project"
  const nameText = before || lead
  const trigger = nameText.match(/(?<![\p{L}])voor(?!\s+(?:een|dit)(?![\p{L}]))\s+/iu)
  const intro = /^(?:(?:dit is|het is)\s+)?(?:een\s+|het\s+)?(?:nieuwe?\s+)?project(?![\p{L}])[\s:.,]*(?:(?:is|heet)\s+)?/iu
  let name = ''
  if (trigger && trigger.index !== undefined) name = nameText.slice(trigger.index + trigger[0].length)
  else if (before || intro.test(nameText) || addressValue) name = nameText.replace(intro, '')
  if (!before) name = upToStop(name)
  name = trimEnds(name)
  if (name) out.name = titleName(name)

  // Place: its label, after the address ("in Purmerend", "Purmerend"), else "in/te <Place>", else a known place anywhere
  const known = new Map(KNOWN_PLACES.map((place) => [place.toLowerCase(), place]))
  const placeFrom = (segment: string, requireMarker: boolean): string => {
    const marker = segment.match(/^(?:(?:in|te)\s+)?/iu)![0]
    if (requireMarker && !marker) return ''
    const words = segment.slice(marker.length).split(' ').filter(Boolean).slice(0, 4)
    for (let n = Math.min(4, words.length); n >= 1; n--) {
      const candidate = words.slice(0, n).join(' ').replace(/[.,;]+$/, '').toLowerCase()
      if (known.has(candidate)) return known.get(candidate)!
    }
    const first = words[0]
    if (marker && first && /^\p{Lu}/u.test(first)) {
      const capped = [first, ...(/^\p{Lu}/u.test(words[1] ?? '') && !/[.,;]$/.test(first) && !pickRoofType(words[1]) ? [words[1]] : [])]
      return capped.join(' ').replace(/[.,;]+$/, '')
    }
    return ''
  }
  const remainder = [addressValue ? lead : '', after, ...rest].filter((part) => part.trim()).join(' , ')
  if (cityValue) {
    out.city = placeFrom(`in ${cityValue}`, true) || personName(upToStop(cityValue))
  }
  out.city ||= (street || addressValue ? placeFrom(after, false) : '') || placeFrom((remainder.match(/(?<![\p{L}])(?:in|te)\s+\S.*$/iu) ?? [''])[0], true)
  if (!out.city) for (const [key, place] of known) if (hasWord(remainder, key)) { out.city = place; break }

  // Roof type and area without their label ("bitumen", "400 vierkante meter")
  const loose = `${before} , ${remainder} , ${cityValue}`
  if (!out.roofType && !roofTypeCandidates) out.roofType = pickRoofType(loose)
  out.area ||= loose.toLowerCase().match(/(\d+(?:[.,]\d+)*)\s*(?:vierkante\s*meter|vierkante|m²|m\s*2|m(?![\p{L}]))/u)?.[1] ?? ''
  if (out.area) out.area = /^\d{1,3}(\.\d{3})+$/.test(out.area) ? out.area.replace(/\./g, '') : out.area.replace('.', ',')

  out.name ||= out.client || out.address
  return { draft: out, roofTypeCandidates }
}


// ---------------------------------------------------------------------------------------------
// Fixed codes (Baudex): category BAL, part BAL-TEG, defect BAL-TEG-01. They never change when something is renamed.
// ---------------------------------------------------------------------------------------------

const lettersOf = (text: string) => text.normalize('NFD').replace(/[^A-Za-z]/g, '').toUpperCase()

function freshCode(base: string, used: Set<string>, prefix = ''): string {
  const letters = lettersOf(base) || 'XXX'
  for (let start = 0; start + 3 <= letters.length; start++) {
    const candidate = `${prefix}${letters.slice(start, start + 3)}`
    if (!used.has(candidate)) return candidate
  }
  for (let n = 1; ; n++) {
    const candidate = `${prefix}${letters.slice(0, 2).padEnd(2, 'X')}${n}`
    if (!used.has(candidate)) return candidate
  }
}

const sameLabel = (a: string, b: string) => a.toLowerCase() === b.toLowerCase()

/**
 * Gives every category, part and standard defect that has no code yet one: first from the same item in the previous lists
 * (a rename keeps its code), then from the defaults in gebreken.json, otherwise a new code.
 */
export function withCodes(next: ListsData, prev?: ListsData | null): ListsData {
  const defaults = defaultLists()
  const usedCategory = new Set(next.categories.map((category) => category.code).filter(Boolean) as string[])
  const categories = next.categories.map((category) => {
    const before = prev?.categories.find((item) => item.name === category.name)
    const fixed = defaults.categories.find((item) => item.name === category.name)
    const code = category.code ?? before?.code ?? fixed?.code ?? freshCode(category.name, usedCategory)
    usedCategory.add(code)
    const usedPart = new Set(category.onderdelen.map((part) => part.code).filter(Boolean) as string[])
    const onderdelen = category.onderdelen.map((part, index) => {
      // Same label before, else (a rename) the part at the same place when the old label is gone
      const beforePart = (part.code ? before?.onderdelen.find((item) => item.code === part.code) : undefined)
        ?? before?.onderdelen.find((item) => item.label === part.label)
        ?? (before && before.onderdelen.length === category.onderdelen.length && !category.onderdelen.some((item) => item.label === before.onderdelen[index]?.label) ? before.onderdelen[index] : undefined)
      const fixedPart = fixed?.onderdelen.find((item) => item.label === part.label)
      const partCode = part.code ?? beforePart?.code ?? fixedPart?.code ?? `${code}-${freshCode(part.label, new Set([...usedPart].map((value) => value.split('-').pop() ?? '')))}`
      usedPart.add(partCode)
      const known: Record<string, string> = { ...(fixedPart?.gebrekCodes ?? {}), ...(beforePart?.gebrekCodes ?? {}), ...(part.gebrekCodes ?? {}) }
      let seq = Math.max(part.defectSeq ?? 0, beforePart?.defectSeq ?? 0, fixedPart?.defectSeq ?? 0)
      const used = new Set(Object.values(known))
      const codes: Record<string, string> = {}
      part.gebreken.forEach((text, i) => {
        if (part.gebrekCodes?.[text]) { codes[text] = part.gebrekCodes[text]; return }
        // A renamed text (same place, old text gone) keeps the code of the old text
        const oldText = beforePart?.gebreken[i]
        const renamed = beforePart && oldText && beforePart.gebreken.length === part.gebreken.length && !part.gebreken.includes(oldText) ? beforePart.gebrekCodes?.[oldText] : undefined
        const existing = renamed ?? beforePart?.gebrekCodes?.[text] ?? fixedPart?.gebrekCodes?.[text]
        if (existing && !Object.values(codes).includes(existing)) { codes[text] = existing; return }
        do seq++; while (used.has(`${partCode}-${String(seq).padStart(2, '0')}`))
        const fresh = `${partCode}-${String(seq).padStart(2, '0')}`
        used.add(fresh)
        codes[text] = fresh
      })
      for (const value of Object.values(codes)) seq = Math.max(seq, Number(value.split('-').pop()) || 0)
      return { ...part, code: partCode, gebrekCodes: codes, defectSeq: seq }
    })
    return { ...category, code, onderdelen }
  })
  return { ...next, roofTypes: next.roofTypes ?? defaults.roofTypes, categories }
}

/** The fixed codes of a category / part / standard defect text (empty for own text). Uses the active lists. */
export function codesFor(categoryName: string, componentLabel: string, defectText: string): { categoryCode: string; componentCode: string; defectCode: string } {
  const category = CATEGORIES.find((item) => item.name === categoryName)
  const part = category?.onderdelen.find((item) => item.label === componentLabel)
  return { categoryCode: category?.code ?? '', componentCode: part?.code ?? '', defectCode: part?.gebrekCodes?.[defectText] ?? '' }
}


// ---------------------------------------------------------------------------------------------
// Device-independent recognition: every phone / browser mishears differently, so words are compared by SOUND
// ---------------------------------------------------------------------------------------------

/** Dutch sound key: ij/ei, ou/au, eu/u, dt/d/t, c/k, ch/g, v/f, z/s, double letters and a final n dropped. */
export function phoneticKey(word: string): string {
  let s = word.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z]/g, '')
  s = s
    .replace(/sch/g, 'sg').replace(/ij/g, 'ei').replace(/y/g, 'i').replace(/ou/g, 'au').replace(/eu/g, 'u')
    .replace(/ch/g, 'g').replace(/ng/g, 'nk').replace(/ck/g, 'k').replace(/qu/g, 'kw').replace(/ph/g, 'f')
    .replace(/c(?=[ei])/g, 's').replace(/c/g, 'k').replace(/v/g, 'f').replace(/z/g, 's').replace(/dt/g, 't')
  s = s.replace(/(.)\1+/g, '$1').replace(/d(?![aeiou])/g, 't').replace(/n$/, '')
  return s
}

const SPOKEN_TERMS = ['dakrand', 'mudcurling', 'pimpling', 'bitumen', 'afvoer', 'afschot', 'pluvia', 'opstand', 'boeideel', 'daktrim', 'tegels', 'lichtkoepel', 'lichtkoepels', 'reinigen', 'vervangen', 'repareren', 'behandelen', 'controleren', 'herstellen']
const GENERIC_LABEL_WORDS = new Set(['algehele', 'indruk', 'opgaand', 'werk', 'vloeibare', 'afdichting'])

/** Terms we compare against: parts, defect words, actions, materials; and every word that is already a known word. */
function lexicon() {
  if (LEXICON) return LEXICON
  const words = new Set<string>(SPOKEN_TERMS)
  const known = new Set<string>([...words, ...STOPWORDS, ...Object.keys(ALIASES), ...Object.keys(NUM_WORDS), 'meter', 'vierkante', 'centimeter', 'centimeters', 'stuks', 'stuk', 'keer', 'komma', 'dakvlak'])
  const wordsIn = (text: string) => text.toLowerCase().match(/\p{L}+/gu) ?? []
  for (const entry of SPEECH_INDEX) {
    for (const word of wordsIn(entry.component.label)) { known.add(word); if (word.length >= 5 && !GENERIC_LABEL_WORDS.has(word)) words.add(word) }
    for (const defect of entry.defects) for (const word of wordsIn(defect.text)) { known.add(word); if (word.length >= 6 && !STOPWORDS.has(word)) words.add(word) }
  }
  for (const action of ACTIONS) for (const word of wordsIn(action)) { known.add(word); words.add(word) }
  for (const item of MATERIAL_ITEMS) for (const word of wordsIn(item.name)) { known.add(word); if (word.length >= 6) words.add(word) }
  LEXICON = { terms: [...words].map((word) => ({ word, key: phoneticKey(word) })), known }
  return LEXICON
}

const bare = (word: string) => word.replace(/^[^\p{L}\d]+|[^\p{L}\d]+$/gu, '')

/**
 * Replaces misheard terms by the term from our lists that sounds the same. One, two and three consecutive words are tried
 * joined ("pimp inc" -> pimpling, "dak rand" -> dakrand). Fuzzy (Levenshtein <= 2 on the sound keys) only for words of 6+
 * letters; short and ordinary (known) words are left alone. "klant"/"krant" is the dakrand only next to a measure or a defect.
 */
export function repairSpoken(text: string): string {
  const { terms, known } = lexicon()
  const parts = text.split(/\s+/).filter(Boolean)
  const out: string[] = []
  for (let i = 0; i < parts.length; ) {
    let replaced = false
    for (const n of [3, 2, 1]) {
      if (i + n > parts.length) continue
      const window = parts.slice(i, i + n)
      const words = window.map((part) => bare(part).toLowerCase())
      if (words.some((word) => !word || /\d/.test(word) || (n > 1 && word.length < 3))) continue
      if (n === 1 && known.has(words[0])) continue
      const joined = words.join('')
      const key = phoneticKey(joined)
      const allKnown = words.every((word) => known.has(word))
      let best: { word: string; distance: number } | null = null
      for (const term of terms) {
        if (Math.abs(term.key.length - key.length) > 2) continue
        const distance = term.key === key ? 0 : key.length >= 6 && term.key.length >= 6 && joined.length >= 6 ? levenshtein(key, term.key) : 9
        // At most 2 typos, and at most 1 per 4 letters: "hoogste" is not "laagste"
        if (distance > 0 && distance > Math.floor(Math.max(key.length, term.key.length) / 4)) continue
        // Words that are all known already (e.g. "dak" "rand"): only an exact sound match may join them
        if (distance > 2 || (allKnown && distance > 0) || (distance === 0 && key.length < 4)) continue
        if (!best || distance < best.distance) best = { word: term.word, distance }
      }
      if (!best) continue
      const trailing = window[window.length - 1].match(/[^\p{L}\d]+$/u)?.[0] ?? ''
      out.push(`${best.word}${trailing}`)
      i += n
      replaced = true
      break
    }
    if (!replaced) { out.push(parts[i]); i++ }
  }
  // "klant" / "krant" is dictation for "dakrand", but only when a measure or a defect follows in the same clause
  const clause = out.join(' ')
  return clause.replace(/(?<![\p{L}])(?:(?:te|de)\s+)?(?:klant|krant)(?![\p{L}])(?=(?:\s+\S+){0,8}?\s+(?:\d+\s*(?:m|m²|meter|cm|vierkante)|vierkante|beschadig\p{L}*|los|verzakt\p{L}*|vervuil\p{L}*|gescheurd|scheur\p{L}*|lek\p{L}*|losgeraakt))/giu, 'dakrand')
}

/** How many terms from our lists a transcript contains: used to pick the best of the recognizer's alternatives. */
export function termScore(text: string): number {
  const { terms, known } = lexicon()
  const cleaned = cleanSpoken(text).toLowerCase()
  const words = cleaned.match(/\p{L}+/gu) ?? []
  const termWords = new Set(terms.map((term) => term.word))
  let score = 0
  for (const word of words) {
    if (termWords.has(word)) score += 2
    else if (known.has(word) && !STOPWORDS.has(word)) score += 1
  }
  score += (cleaned.match(/\d+(?:[.,]\d+)?\s*(?:m²|m2|m|meter|vierkante|cm|stuks?)/gu) ?? []).length * 2
  score += (cleaned.match(/(?<![\p{L}])(?:repar|vervang|reinig|behandel|controleer)\p{L}*/gu) ?? []).length * 2
  return score
}

/**
 * Glues two pieces of dictation together without repeating words: Chrome on Android sometimes sends the same final result
 * again, or one that starts with everything said before, and a restarted session may repeat the last words.
 */
export function mergeTranscript(a: string, b: string): string {
  const left = a.trim()
  const right = b.trim()
  if (!left) return right
  if (!right) return left
  const norm = (value: string) => value.toLowerCase().split(/\s+/).map((word) => word.replace(/[^\p{L}\d]/gu, '')).filter(Boolean)
  const x = norm(left)
  const y = norm(right)
  if (y.length >= x.length && x.every((word, index) => word === y[index])) return right // b repeats a and goes on
  if (x.length >= y.length && y.every((word, index) => word === x[x.length - y.length + index])) return left // b is the tail of a
  for (let size = Math.min(x.length, y.length); size >= 2; size--) {
    if (x.slice(x.length - size).every((word, index) => word === y[index])) {
      // Drop the first `size` words of b (the original spelling of the rest is kept)
      const rest = right.split(/\s+/).filter((word) => /[\p{L}\d]/u.test(word)).slice(size)
      return [left, ...rest].join(' ')
    }
  }
  return `${left} ${right}`
}
