// Run with: npm run test:parse
// Scores the speech parser on tests/parse-cases.json: every expected field of every defect is one point (plus one point
// per case for the number of defects), so you see per field what is right and wrong and one total score.
import { readFileSync } from 'node:fs'
import { CONFIDENCE_THRESHOLD, applyLists, defaultLists, parseProjectDetailed, parseSpeechMulti, type ProjectDraft } from '../src/lib/speech.ts'

const lists = defaultLists()
// A property that was added later in "Lijsten beheren"
lists.categories.find((category) => category.name === 'Doorvoeren')!.onderdelen.find((item) => item.label === 'Lichtkoepels')!.eigenschappen.push('Transparant')
applyLists(lists)

type Expect = { check?: string[]; sure?: string[]; candidates?: Record<string, string[]>; source?: string; roofSection?: string; category?: string; count?: string; unit?: string; component?: string; defect?: string; action?: string; tags?: string[]; noteHas?: string[]; noteNot?: string[]; size?: string; width?: string }
type Case = { name: string; text: string; sections?: string[]; ctx?: Record<string, unknown>; items: Expect[]; skipped?: string[] }
const data = JSON.parse(readFileSync(new URL('../tests/parse-cases.json', import.meta.url), 'utf-8')) as { defects: Case[]; projects: { text: string; want: Partial<ProjectDraft>; check?: string[] }[] }

let good = 0
let total = 0
const byField = new Map<string, { good: number; total: number }>()
const verbose = process.argv.includes('--verbose') || process.argv.includes('-v')
const point = (field: string, ok: boolean, line: string) => {
  total++
  if (ok) good++
  const stat = byField.get(field) ?? { good: 0, total: 0 }
  stat.total++
  if (ok) stat.good++
  byField.set(field, stat)
  if (!ok || verbose) console.log(`  ${ok ? 'goed' : 'FOUT'}  ${line}`)
}

for (const test of data.defects) {
  const result = parseSpeechMulti(test.text, test.sections ?? null, test.ctx as never)
  const header = `${test.name}`
  const lines: string[] = []
  const before = total - good
  point('aantal gebreken', result.items.length === test.items.length, `aantal gebreken: verwacht ${test.items.length}, kreeg ${result.items.length} (${result.items.map((item) => item.component || '—').join(' | ')})`)
  test.items.forEach((want, index) => {
    const got = result.items[index]
    const label = `[${index + 1}]`
    const fields: [string, string | undefined, string | undefined][] = [
      ['onderdeel', want.component, got?.component], ['categorie', want.category, got?.category], ['gebrek', want.defect, got?.defect],
      ['actie', want.action, got?.action], ['aantal', want.count, got?.count], ['maat', want.size, got?.size], ['eenheid', want.unit, got?.unit], ['breedte', want.width, got?.width], ['dakvlak', want.roofSection, got?.roofSection],
    ]
    for (const [field, expected, actual] of fields) if (expected !== undefined) point(field, actual === expected, `${label} ${field}: verwacht '${expected}', kreeg '${actual ?? ''}'`)
    // Confidence: "check" fields must be uncertain (empty or yellow, with candidates), "sure" fields must be filled with confidence >= 0.8
    for (const field of want.check ?? []) point('zekerheid', (got?.confidence[field as 'component'] ?? 1) < CONFIDENCE_THRESHOLD, `${label} ${field} moet 'Controleer' zijn: zekerheid ${got?.confidence[field as 'component'] ?? 'onbekend'}, waarde '${(got as never as Record<string, string>)?.[field] ?? ''}'`)
    for (const field of want.sure ?? []) point('zekerheid', (got?.confidence[field as 'component'] ?? 0) >= CONFIDENCE_THRESHOLD, `${label} ${field} moet zeker zijn: zekerheid ${got?.confidence[field as 'component'] ?? 'onbekend'}`)
    for (const [field, values] of Object.entries(want.candidates ?? {})) for (const value of values) point('kandidaten', Boolean(got?.candidates[field as 'component']?.some((candidate) => candidate.value === value)), `${label} kandidaten ${field} bevatten '${value}': kreeg ${JSON.stringify(got?.candidates[field as 'component']?.map((candidate) => candidate.value) ?? [])}`)
    if (want.source) point('bron', Boolean(got?.source.toLowerCase().includes(want.source)), `${label} bron bevat '${want.source}': kreeg '${got?.source ?? ''}'`)
    for (const tag of want.tags ?? []) point('eigenschappen', Boolean(got?.tags.includes(tag)), `${label} eigenschap '${tag}': kreeg '${got?.tags.join(', ') ?? ''}'`)
    for (const part of want.noteHas ?? []) point('opmerking', Boolean(got?.note.includes(part)), `${label} opmerking bevat '${part}': kreeg '${got?.note ?? ''}'`)
    for (const part of want.noteNot ?? []) point('opmerking', !got?.note.toLowerCase().includes(part.toLowerCase()), `${label} opmerking bevat niet '${part}': kreeg '${got?.note ?? ''}'`)
  })
  for (const part of test.skipped ?? []) point('locatie eruit', result.skipped.includes(part), `'${part}' overgeslagen: kreeg ${JSON.stringify(result.skipped)}`)
  void header; void lines; void before
}

for (const test of data.projects) {
  const { draft: got, roofTypeCandidates } = parseProjectDetailed(test.text)
  if (test.check?.includes('roofType')) point('zekerheid', !got.roofType && Boolean(roofTypeCandidates?.length), `project "${test.text.slice(0, 40)}…" daktype moet leeg + 'Controleer' met chips zijn: kreeg '${got.roofType}' ${JSON.stringify(roofTypeCandidates)}`)
  for (const [key, value] of Object.entries(test.want)) point(`project ${key}`, got[key as keyof ProjectDraft] === value, `project "${test.text.slice(0, 40)}…" ${key}: verwacht '${value}', kreeg '${got[key as keyof ProjectDraft]}'`)
}

console.log('\nPer veld:')
for (const [field, stat] of [...byField.entries()].sort()) console.log(`  ${field.padEnd(18)} ${stat.good}/${stat.total}  ${Math.round((100 * stat.good) / stat.total)}%`)
const score = (100 * good) / total
console.log(`\nTotaalscore: ${good}/${total} = ${score.toFixed(1)}%  (doel: ≥ 95%)`)
process.exit(score >= 95 ? 0 : 1)
