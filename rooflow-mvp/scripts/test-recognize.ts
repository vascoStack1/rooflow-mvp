// Run with: npm run test:recognize
// Checks that misspelled brands and materials in spoken sentences are recognized, using the default lists
// from src/data/gebreken.json.
import { readFileSync } from 'node:fs'
import { levenshtein, recognizeItem, type ListItem } from '../src/lib/recognize.ts'

const data = JSON.parse(readFileSync(new URL('../src/data/gebreken.json', import.meta.url), 'utf-8'))
const toItems = (list: { name: string; aliassen: string[] }[]): ListItem[] => list.map((item) => ({ name: item.name, aliases: item.aliassen }))
const brands = toItems(data.merken)
const materials = toItems(data.materialen)
const words = (sentence: string) => sentence.toLowerCase().match(/[\p{L}\d]+/gu) ?? []

type Case = { sentence: string; brand?: string; material?: string; brandFrom?: string }
const cases: Case[] = [
  { sentence: 'Dakvlak A, plooivorming, SBS bitumen van ikopal, 12 vierkante meter', brand: 'Icopal', material: 'SBS bitumen', brandFrom: 'ikopal' },
  { sentence: 'De dakbedekking is van ie ko pal en moet gerepareerd worden', brand: 'Icopal', brandFrom: 'ie ko pal' },
  { sentence: 'Blaasvorming in de derby gum dakbedekking', brand: 'Derbigum', brandFrom: 'derby gum' },
  { sentence: 'Het dak is bedekt met derbigom, 40 vierkante meter', brand: 'Derbigum', brandFrom: 'derbigom' },
  { sentence: 'fairstone EPDM, scheur van twee meter', brand: 'Firestone', material: 'EPDM', brandFrom: 'fairstone' },
  { sentence: 'Merk is firestoon, e p d m folie', brand: 'Firestone', material: 'EPDM', brandFrom: 'firestoon' },
  { sentence: 'Soprima dakbaan, a p p bitumen', brand: 'Soprema', material: 'APP bitumen', brandFrom: 'soprima' },
  { sentence: 'sopreema met s b s bitumen', brand: 'Soprema', material: 'SBS bitumen', brandFrom: 'sopreema' },
  { sentence: 'Het merk is ie ka o', brand: 'IKO', brandFrom: 'ie ka o' },
  { sentence: 'Dakbaan van iko, p v c', brand: 'IKO', material: 'PVC' },
  { sentence: 'Icopaal dakbedekking tpo', brand: 'Icopal', material: 'TPO', brandFrom: 'icopaal' },
  { sentence: 'Ik zie een scheur in het dak van twee meter', },
]

let failed = 0
const check = (label: string, ok: boolean, detail: string) => {
  if (!ok) failed++
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${label}${ok ? '' : `: ${detail}`}`)
}

check('levenshtein ikopal/icopal = 1', levenshtein('ikopal', 'icopal') === 1, String(levenshtein('ikopal', 'icopal')))
check('levenshtein kitten/sitting = 3', levenshtein('kitten', 'sitting') === 3, String(levenshtein('kitten', 'sitting')))

for (const test of cases) {
  const w = words(test.sentence)
  const material = recognizeItem(w, materials)
  const skip = new Set(material?.indices ?? [])
  const brand = recognizeItem(w, brands, skip)
  const gotBrand = brand?.item.name
  const gotMaterial = material?.item.name
  const label = `"${test.sentence}"`
  check(`${label} -> merk ${test.brand ?? '(geen)'}`, gotBrand === test.brand, `kreeg ${gotBrand}`)
  check(`${label} -> materiaal ${test.material ?? '(geen)'}`, gotMaterial === test.material, `kreeg ${gotMaterial}`)
  if (test.brandFrom) check(`${label} -> herkend uit '${test.brandFrom}'`, brand?.from === test.brandFrom, `kreeg ${brand?.from}`)
}

console.log(failed ? `\n${failed} test(s) mislukt` : '\nAlle tests geslaagd')
process.exit(failed ? 1 : 0)
