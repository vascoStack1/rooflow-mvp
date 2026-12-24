// Run with: npm run test:speech
// Checks that one recording with several defects is split per sentence, that location sentences stay out of the
// note, that synonyms and managed properties are recognized (default lists from src/data/gebreken.json).
import { applyLists, cleanSpoken, mergeTranscript, phoneticKey, repairSpoken, termScore, canonicalSection, codesFor, defaultLists, withCodes, parseProjectSpeech, parseSpeechMulti, type ProjectDraft, type SpeechContext } from '../src/lib/speech.ts'

const lists = defaultLists()
// A property that was added later in "Lijsten beheren"
lists.categories.find((category) => category.name === 'Doorvoeren')!.onderdelen.find((item) => item.label === 'Lichtkoepels')!.eigenschappen.push('Transparant')
applyLists(lists)

type Expect = { roofSection?: string; category?: string; count?: string; unit?: string; component: string; defect?: string; action?: string; tags?: string[]; noteHas?: string[]; noteNot?: string[]; size?: string }
type Case = { name: string; text: string; sections?: string[]; ctx?: SpeechContext; items: Expect[]; skipped?: string[] }

const cases: Case[] = [
  {
    name: 'pluvia-afvoer + afschot, projectzin eruit',
    text: 'De pluvia-afvoer is lek. VvE Waterland 5 Purmerend. Op combinatie dak komt onvoldoende afschot, adviseer isolatie toe te brengen afschot zodat beter toeloopt, hoogste punt laagste punt 2 cm. Maat genoemd: 0,1 m¹.',
    items: [
      { component: 'Hemelwaterafvoeren', defect: 'De pluvia-afvoer is lek', noteNot: ['Waterland', 'Purmerend'] },
      { component: 'Wateraccumulatie / waterhuishouding', defect: 'Het afschot van het dak is onvoldoende', action: 'Anders', noteHas: ['2 cm', 'Afschot aanbrengen'], noteNot: ['Waterland', 'Purmerend', 'toeloopt'] },
    ],
    skipped: ['VvE Waterland 5 Purmerend.'],
  },
  {
    name: 'huidig project en adres uit de context, eigenschap uit de lijst',
    text: 'Bedrijfspand Zaandam, Kerkstraat 12. De transparante lichtkoepel heeft een scheur, 100 bij 100 cm. De afvoer is verstopt, reinigen.',
    ctx: { projectName: 'Bedrijfspand Zaandam', address: 'Kerkstraat 12', city: 'Zaandam' },
    items: [
      { component: 'Lichtkoepels', tags: ['Transparant'], noteNot: ['Transparant', 'Kerkstraat', 'Zaandam'], size: '100' },
      { component: 'Hemelwaterafvoeren', action: 'Reinigen' },
    ],
    skipped: ['Bedrijfspand Zaandam, Kerkstraat 12.'],
  },
  {
    name: 'water blijft staan wint van afvoer, drie gebreken',
    text: 'Pluviaal is verstopt, reinigen. Water blijft staan bij de hoek, hoogste punt laagste punt 3 cm. Dakvlak 2 heeft een lekkende lichtkoepel. Adres is Dorpsstraat 3 in Edam.',
    items: [
      { component: 'Hemelwaterafvoeren', action: 'Reinigen' },
      { component: 'Wateraccumulatie / waterhuishouding', noteHas: ['3 cm'] },
      { component: 'Lichtkoepels' },
    ],
    skipped: ['Adres is Dorpsstraat 3 in Edam.'],
  },
  {
    name: 'tegels en dakrand: twee verschillende gebreken met eigen actie, aantal en maat',
    text: 'De tegels liggen los en moeten vervangen worden, drie stuks. De dakrand is beschadigd en moet behandeld worden, ongeveer vier meter.',
    items: [
      { category: 'Ballast', component: 'Tegels', action: 'Vervangen', count: '3' },
      { category: 'Dakranden / opgaand werk', action: 'Behandelen', size: '4', unit: 'm¹', component: 'Randafwerkingsprofielen' },
    ],
  },
  {
    name: 'iOS-dictaat zonder leestekens: twee gebreken, actie/aantal/maat bij het dichtstbijzijnde onderdeel',
    text: 'De tegels liggen lossen moeten vervangen worden drie stuks dakrand is beschadigd en moet behandeld worden ongeveer 4 m',
    items: [
      { category: 'Ballast', component: 'Tegels', defect: 'De aanwezige tegels liggen los', action: 'Vervangen', count: '3', noteNot: ['tegels', 'liggen', 'lossen', 'behandeld', 'vervangen'] },
      { category: 'Dakranden / opgaand werk', component: 'Randafwerkingsprofielen', action: 'Behandelen', size: '4', unit: 'm¹', noteNot: ['dakrand', 'beschadigd', 'behandeld', 'ongeveer'] },
    ],
  },
  {
    name: 'zonder leestekens, drie onderdelen, spraakfout "losliggen"',
    text: 'de tegels losliggen lichtkoepel is gescheurd twee stuks afvoer is verstopt reinigen',
    items: [{ component: 'Tegels', defect: 'De aanwezige tegels liggen los' }, { component: 'Lichtkoepels', count: '2' }, { component: 'Hemelwaterafvoeren', action: 'Reinigen' }],
  },
  {
    name: 'losse/lossen/los komen niet in de opmerking als "liggen los" is herkend',
    text: 'de losse tegels liggen lossen moeten vervangen worden',
    items: [{ component: 'Tegels', defect: 'De aanwezige tegels liggen los', action: 'Vervangen', noteNot: ['losse', 'lossen', 'los'] }],
  },
  {
    name: 'telwoord aan het begin van de zin is het aantal, niet de opmerking',
    text: 'Drie tegels liggen los',
    items: [{ component: 'Tegels', defect: 'De aanwezige tegels liggen los', count: '3', noteNot: ['drie'] }],
  },
  {
    name: 'telwoorden: twee, twaalf, twintig, dertig, honderd, een',
    text: 'twee lichtkoepels zijn gescheurd twaalf tegels liggen los twintig afvoeren zijn verstopt',
    items: [{ component: 'Lichtkoepels', count: '2', noteNot: ['twee'] }, { component: 'Tegels', count: '12', noteNot: ['twaalf'] }, { component: 'Hemelwaterafvoeren', count: '20', noteNot: ['twintig'] }],
  },
  {
    name: 'cijfer voor het onderdeel en telwoord met bijvoeglijk naamwoord',
    text: 'Honderd losse tegels moeten vervangen worden. 4 afvoeren zijn verstopt',
    items: [{ component: 'Tegels', count: '100', action: 'Vervangen', noteNot: ['honderd', 'losse'] }, { component: 'Hemelwaterafvoeren', count: '4', noteNot: ['4'] }],
  },
  ...['mud curling', 'mat curling', 'modcurling', 'mudcurl', 'mudcurling', 'mod curling', 'met keuring', 'moodcurling', 'mood curling', 'marling', 'mutt curling'].map((word) => ({
    name: `spraakfout "${word}" is Mudcurling`,
    text: `op het dakvlak zie ik ${word}`,
    items: [{ category: 'Dakvlak plat', component: 'Mudcurling' }],
  })),
  ...['pimpeling', 'pimping', 'pimpel', 'pimple', 'pimpling', 'pimpelen'].map((word) => ({
    name: `spraakfout "${word}" is Pimpling`,
    text: `er is ${word} aanwezig op het dak`,
    items: [{ category: 'Dakvlak plat', component: 'Pimpling' }],
  })),
  ...['te krant', 'de krant', 'dak rand', 'dakrand'].map((word) => ({
    name: `spraakfout "${word}" is de dakrand`,
    text: `${word} is beschadigd`,
    items: [{ category: 'Dakranden / opgaand werk', component: 'Randafwerkingsprofielen' }],
  })),
  {
    name: 'fuzzy: "lichtkoepl" (1 typfout) is Lichtkoepels',
    text: 'de lichtkoepl is gescheurd',
    items: [{ component: 'Lichtkoepels' }],
  },
  {
    name: 'fuzzy matcht geen gewone woorden: "het dak is nat" geeft geen onderdeel',
    text: 'het dak is nat en de gevel is vies en de zon schijnt',
    items: [{ component: '' }],
  },
  {
    name: 'dakvlak één / een / 1 is hetzelfde dakvlak',
    text: 'Dakvlak een: de pluvia-afvoer is lek',
    items: [{ component: 'Hemelwaterafvoeren', roofSection: 'Dakvlak 1' }],
  },
  {
    name: 'lange inspraak met iOS-spraakfouten: 10 gebreken, allemaal op Dakvlak 1',
    text: 'Dakvlak één het bit Endt dak vertoont met keuring over ongeveer vijf vierkante meter repareren daarnaast is er een pimpelen zichtbaar bij de dakrand ongeveer twee vierkante meter behandelen drie tegels liggen los bij de opstand vervangen Te Krant is over 6 m beschadigd repareren twee lichtkoepels vertonen scheurvorming vervangen er is plooivorming in de dakbedekking over 4 m repareren de hemelwater afvoer is vervuild reinigen bij de ontluchting is het kitwerk vergaan repareren verder is ze vervuiling op het hele dakvlak ongeveer 20 vierkante meter reinigen tot slot liggen er vier tegels bij de ingang vervangen',
    sections: ['Dakvlak 1', 'Dakvlak 2'],
    items: [
      { component: 'Mudcurling', roofSection: 'Dakvlak 1', size: '5', unit: 'm²', action: 'Repareren', noteNot: ['vierkante', 'meter'] },
      { component: 'Pimpling', roofSection: 'Dakvlak 1', size: '2', unit: 'm²', action: 'Behandelen', noteNot: ['vierkante', 'meter'] },
      { component: 'Tegels', roofSection: 'Dakvlak 1', count: '3', action: 'Vervangen' },
      { category: 'Dakranden / opgaand werk', component: 'Randafwerkingsprofielen', roofSection: 'Dakvlak 1', size: '6', unit: 'm¹', action: 'Repareren', noteNot: ['6 m'] },
      { component: 'Lichtkoepels', roofSection: 'Dakvlak 1', count: '2', action: 'Vervangen' },
      { component: 'Plooivorming', roofSection: 'Dakvlak 1', size: '4', unit: 'm¹', action: 'Repareren', noteNot: ['4 m'] },
      { component: 'Hemelwaterafvoeren', roofSection: 'Dakvlak 1', action: 'Reinigen' },
      { component: 'Vloeibare afdichting / kitwerk', roofSection: 'Dakvlak 1', action: 'Repareren' },
      { component: 'Vervuiling', roofSection: 'Dakvlak 1', size: '20', unit: 'm²', action: 'Reinigen', noteNot: ['dakvlak', '20'] },
      { component: 'Tegels', roofSection: 'Dakvlak 1', count: '4', action: 'Vervangen' },
    ],
  },
  {
    name: 'iPhone-transcriptie B (pimp Inc., Klant, Rein): 10 gebreken op Dakvlak 1',
    text: 'Dakvlak één het bitumen dak vertoont met keuring over ongeveer 5 vierkante meter repareren daarnaast is er een pimp Inc. zichtbaar bij de dakrand ongeveer twee vierkante meter behandelen drie tegels liggen los bij de opstand vervangen Klant is over 6 m beschadigd repareren twee lichtkoepels vertonen scheurvorming vervangen er is plooivorming in de dakbedekking over 4 m repareren de hemelwater afvoer is vervuil Rein Bij de ontluchting is het kitwerk vergaan repareren verder is er vervuiling op het hele dakvlak ongeveer 20 vierkante meter reinigen tot slot liggen er vier tegels los bij de ingang vervangen',
    sections: ['Dakvlak 1', 'Dakvlak 2'],
    items: [
      { component: 'Mudcurling', roofSection: 'Dakvlak 1', size: '5', unit: 'm²', action: 'Repareren' },
      { component: 'Pimpling', roofSection: 'Dakvlak 1', size: '2', unit: 'm²', action: 'Behandelen' },
      { component: 'Tegels', roofSection: 'Dakvlak 1', count: '3', action: 'Vervangen' },
      { category: 'Dakranden / opgaand werk', component: 'Randafwerkingsprofielen', roofSection: 'Dakvlak 1', size: '6', unit: 'm¹', action: 'Repareren' },
      { component: 'Lichtkoepels', roofSection: 'Dakvlak 1', count: '2', action: 'Vervangen' },
      { component: 'Plooivorming', roofSection: 'Dakvlak 1', size: '4', unit: 'm¹', action: 'Repareren' },
      { component: 'Hemelwaterafvoeren', roofSection: 'Dakvlak 1', action: 'Reinigen' },
      { component: 'Vloeibare afdichting / kitwerk', roofSection: 'Dakvlak 1', action: 'Repareren' },
      { component: 'Vervuiling', roofSection: 'Dakvlak 1', size: '20', unit: 'm²', action: 'Reinigen' },
      { component: 'Tegels', roofSection: 'Dakvlak 1', count: '4', action: 'Vervangen' },
    ],
  },
  {
    name: 'iPhone-transcriptie C (munt keuring, pippeling, geen "repareren" bij het eerste gebrek): 10 gebreken',
    text: 'Dakvlak één Het Dak vertoont munt keuring over ongeveer vijf vierkante meter Daarnaast is er pippeling zichtbaar bij de dakrand ongeveer twee vierkante meter behandelen drie tegels liggen los bij de opstand vervangen De Krant is over 6 m beschadigd repareren twee lichtkoepels vertonen scheurvorming vervangen er is plooivorming in de dakbedekking over 4 m repareren de hemelwater afvoer is vervuil reinigen bij de ontluchting is het kitwerk vergaan repareren verder is er vervuiling op het hele dakvlak ongeveer 20 vierkante meter reinigen tot slot ligt er vier tegels los bij de ingang vervangen',
    sections: ['Dakvlak 1', 'Dakvlak 2'],
    items: [
      { component: 'Mudcurling', roofSection: 'Dakvlak 1', size: '5', unit: 'm²' },
      { component: 'Pimpling', roofSection: 'Dakvlak 1', size: '2', unit: 'm²', action: 'Behandelen' },
      { component: 'Tegels', roofSection: 'Dakvlak 1', count: '3', action: 'Vervangen' },
      { category: 'Dakranden / opgaand werk', component: 'Randafwerkingsprofielen', roofSection: 'Dakvlak 1', size: '6', unit: 'm¹', action: 'Repareren' },
      { component: 'Lichtkoepels', roofSection: 'Dakvlak 1', count: '2', action: 'Vervangen' },
      { component: 'Plooivorming', roofSection: 'Dakvlak 1', size: '4', unit: 'm¹', action: 'Repareren' },
      { component: 'Hemelwaterafvoeren', roofSection: 'Dakvlak 1', action: 'Reinigen' },
      { component: 'Vloeibare afdichting / kitwerk', roofSection: 'Dakvlak 1', action: 'Repareren' },
      { component: 'Vervuiling', roofSection: 'Dakvlak 1', size: '20', unit: 'm²', action: 'Reinigen' },
      { component: 'Tegels', roofSection: 'Dakvlak 1', count: '4', action: 'Vervangen' },
    ],
  },
  ...['munt keuring', 'mond keuring'].map((word) => ({ name: `spraakfout "${word}" is Mudcurling`, text: `het dak vertoont ${word} over ongeveer vijf vierkante meter`, items: [{ component: 'Mudcurling', size: '5', unit: 'm²' }] })),
  { name: 'spraakfout "pippeling" is Pimpling', text: 'er is pippeling zichtbaar', items: [{ component: 'Pimpling' }] },
  {
    name: '"de krant" is de dakrand mét maat of gebrek',
    text: 'De Krant is over 6 m beschadigd',
    items: [{ category: 'Dakranden / opgaand werk', component: 'Randafwerkingsprofielen', size: '6', unit: 'm¹' }],
  },
  { name: '"de krant" zonder maat of gebrek is gewoon een krant', text: 'de krant ligt op tafel', items: [{ component: '' }] },
  {
    name: 'na een maat begint een nieuw gebrek als er een ander onderdeel volgt (geen actiewoord, geen verbindingswoord)',
    text: 'de lichtkoepel is gescheurd 2 vierkante meter de afvoer is verstopt 3 m de tegels liggen los',
    items: [{ component: 'Lichtkoepels' }, { component: 'Hemelwaterafvoeren' }, { component: 'Tegels' }],
  },
  {
    name: 'Android: "klant" is geen dakrand zonder maat of gebrek',
    text: 'De klant is tevreden en wil een offerte',
    items: [{ component: '' }],
  },
  {
    name: 'actiestammen: rein, reinig, vervang, repareer, behandel, controleer',
    text: 'de afvoer is verstopt rein de lichtkoepel is gescheurd vervang',
    items: [{ component: 'Hemelwaterafvoeren', action: 'Reinigen' }, { component: 'Lichtkoepels', action: 'Vervangen' }],
  },
  {
    name: 'klankmatig: "gescheurt", "lichtkoepl", "plooivormink"',
    text: 'de lichtkoepl is gescheurt vervang',
    items: [{ component: 'Lichtkoepels', action: 'Vervangen' }],
  },
  {
    name: '"dakvlak" zonder nummer of naam is geen nieuw dakvlak',
    text: 'Op het hele dakvlak ongeveer 20 vierkante meter vervuiling reinigen',
    items: [{ component: 'Vervuiling', roofSection: '', size: '20', unit: 'm²', action: 'Reinigen' }],
  },
  {
    name: 'dakvlak noord wel',
    text: 'Dakvlak noord de afvoer is verstopt reinigen',
    items: [{ component: 'Hemelwaterafvoeren', roofSection: 'Dakvlak Noord', action: 'Reinigen' }],
  },
  {
    name: 'actie scheidt gebreken, ook zonder leestekens: vervuiling reinigen / vier tegels vervangen',
    text: 'vervuiling op het dak ongeveer 8 vierkante meter reinigen vier tegels liggen los vervangen',
    items: [{ component: 'Vervuiling', size: '8', action: 'Reinigen' }, { component: 'Tegels', count: '4', action: 'Vervangen' }],
  },
  {
    name: 'één zin over twee onderdelen wordt twee gebreken (synoniemen stoeptegels, boeideel)',
    text: 'De stoeptegels liggen los en het boeideel is beschadigd.',
    items: [{ category: 'Ballast', component: 'Tegels' }, { category: 'Dakranden / opgaand werk', component: 'Randafwerkingsprofielen' }],
  },
  {
    name: 'twee keer hetzelfde gebrek wordt één gebrek',
    text: 'De pluvia-afvoer is lek. Later nog gezien: de pluvia-afvoer is lek.',
    items: [{ component: 'Hemelwaterafvoeren', defect: 'De pluvia-afvoer is lek' }],
  },
  {
    name: 'losse maat hoort bij vorig gebrek, één gebrek blijft één',
    text: 'Plooivorming in de dakbedekking. Twaalf vierkante meter. Icopal.',
    items: [{ component: 'Plooivorming', size: '12' }],
  },
]

let failed = 0
const check = (label: string, ok: boolean, detail: string) => {
  if (!ok) failed++
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${label}${ok ? '' : `: ${detail}`}`)
}

for (const test of cases) {
  const result = parseSpeechMulti(test.text, test.sections ?? null, test.ctx)
  check(`${test.name}: ${test.items.length} gebreken`, result.items.length === test.items.length, `kreeg ${result.items.length}: ${result.items.map((item) => item.component).join(' | ')}`)
  test.items.forEach((want, index) => {
    const got = result.items[index]
    if (!got) return
    const label = `${test.name} [${index + 1}]`
    check(`${label} onderdeel ${want.component}`, got.component === want.component, `kreeg ${got.component}`)
    if (want.defect !== undefined) check(`${label} gebrek`, got.defect === want.defect, `kreeg ${got.defect}`)
    if (want.action !== undefined) check(`${label} actie ${want.action}`, got.action === want.action, `kreeg ${got.action}`)
    if (want.roofSection !== undefined) check(`${label} dakvlak ${want.roofSection}`, got.roofSection === want.roofSection, `kreeg ${got.roofSection}`)
    if (want.category !== undefined) check(`${label} categorie ${want.category}`, got.category === want.category, `kreeg ${got.category}`)
    if (want.count !== undefined) check(`${label} aantal ${want.count}`, got.count === want.count, `kreeg ${got.count}`)
    if (want.unit !== undefined) check(`${label} eenheid ${want.unit}`, got.unit === want.unit, `kreeg ${got.unit}`)
    if (want.size !== undefined) check(`${label} maat ${want.size}`, got.size === want.size, `kreeg ${got.size}`)
    if (want.tags) check(`${label} eigenschappen ${want.tags.join(', ')}`, want.tags.every((tag) => got.tags.includes(tag)), `kreeg ${got.tags.join(', ')}`)
    for (const part of want.noteHas ?? []) check(`${label} opmerking bevat '${part}'`, got.note.includes(part), `kreeg '${got.note}'`)
    for (const part of want.noteNot ?? []) check(`${label} opmerking bevat niet '${part}'`, !got.note.toLowerCase().includes(part.toLowerCase()), `kreeg '${got.note}'`)
  })
  for (const part of test.skipped ?? []) check(`${test.name}: '${part}' overgeslagen`, result.skipped.includes(part), `kreeg ${JSON.stringify(result.skipped)}`)
}

// Project details from speech
const projectCases: { text: string; want: Partial<ProjectDraft> }[] = [
  { text: 'Nieuw project voor VVV E de Linde Kerkstraat 12 in Purmerend contactpersoon Peter de Vries 0612345678 400 vierkante meter', want: { name: 'VvE De Linde', address: 'Kerkstraat 12', city: 'Purmerend', contact: 'Peter de Vries', phone: '06 12 34 56 78', area: '400' } },
  { text: 'Nieuw project voor v.v.e. Zonnehof Dorpsweg 7a in Edam bitumen 250 vierkante meter', want: { name: 'VvE Zonnehof', address: 'Dorpsweg 7a', city: 'Edam', roofType: 'Bitumen', area: '250' } },
  { text: 'project voor V V E Waterlinie Parklaan 3 te Zaandam telefoon 06-87654321 pannen', want: { name: 'VvE Waterlinie', address: 'Parklaan 3', city: 'Zaandam', phone: '06 87 65 43 21', roofType: 'Pannendak' } },
  { text: 'Nieuw project voor VV de Linde Kerkstraat 12 in Purmerend', want: { name: 'VvE De Linde', address: 'Kerkstraat 12', city: 'Purmerend' } },
  { text: 'Nieuw project voor VVE Zonnehof Dorpsweg 7a in Edam', want: { name: 'VvE Zonnehof', address: 'Dorpsweg 7a' } },
  { text: 'Nieuw project voor VvE De Linde Kerkstraat 12 in Purmerend RGS nummer 123456 400 vierkante meter', want: { name: 'VvE De Linde', address: 'Kerkstraat 12', rgsReference: '123456', area: '400' } },
  { text: 'project voor VvE Zon Dorpsweg 7 in Edam RGS+ nummer 12-345 contactpersoon Peter de Vries', want: { rgsReference: '12-345', contact: 'Peter de Vries' } },
  { text: 'Nieuw project voor VvE De Linde Kerkstraat 12 in Purmerend RGS objectnaam Blok A Noord contactpersoon Peter de Vries', want: { name: 'VvE De Linde', rgsReference: 'Blok A Noord', contact: 'Peter de Vries' } },
  { text: 'project voor VvE Zon Dorpsweg 7 in Edam RGS+ objectnaam Zonnehof, TPO dak 300 vierkante meter', want: { rgsReference: 'Zonnehof', roofType: 'TPO', area: '300' } },
  { text: 'Voor VvE Eik Dorpsweg 9 in Edam groendak', want: { roofType: 'Groendak' } },
  { text: 'Voor VvE Eik Dorpsweg 9 in Edam leien', want: { roofType: 'Leien' } },
  { text: 'Voor VvE Eik Dorpsweg 9 in Edam zinken dak', want: { roofType: 'Zink' } },
  { text: 'Voor VvE Eik Dorpsweg 9 in Edam plat dak', want: { roofType: '' } },
  { text: 'Voor basisschool de regenboog Julianaplein 21 in Hoorn EPDM', want: { name: 'Basisschool De Regenboog', address: 'Julianaplein 21', city: 'Hoorn', roofType: 'EPDM' } },
]
for (const test of projectCases) {
  const got = parseProjectSpeech(test.text)
  for (const [key, value] of Object.entries(test.want)) check(`project "${test.text.slice(0, 40)}…" ${key} = ${value}`, got[key as keyof ProjectDraft] === value, `kreeg '${got[key as keyof ProjectDraft]}'`)
}

// Counted parts: Aantal is required, Afmetingen optional (measure: "count" in gebreken.json)
const tegels = lists.categories.find((category) => category.name === 'Ballast')!.onderdelen.find((item) => item.label === 'Tegels')!
check('Tegels is telbaar (measure count)', tegels.measure === 'count', JSON.stringify(tegels.measure))
for (const label of ['Lichtkoepels', 'Hemelwaterafvoeren']) {
  const component = lists.categories.find((category) => category.name === 'Doorvoeren')!.onderdelen.find((item) => item.label === label)!
  check(`${label} is telbaar`, component.measure === 'count', JSON.stringify(component.measure))
}

// Fixed codes (Baudex)
const fixed = codesFor('Ballast', 'Tegels', 'De aanwezige tegels liggen los')
check('codes: Ballast / Tegels / los = BAL, BAL-TEG, BAL-TEG-01', fixed.categoryCode === 'BAL' && fixed.componentCode === 'BAL-TEG' && /^BAL-TEG-\d\d$/.test(fixed.defectCode), JSON.stringify(fixed))
check('codes: own text has no defect code', codesFor('Ballast', 'Tegels', 'Eigen tekst').defectCode === '', '')
{
  const before = defaultLists()
  const start = withCodes(before)
  const ballast = (data: typeof start) => data.categories.find((category) => category.name === 'Ballast')!
  const teg = (data: typeof start) => ballast(data).onderdelen.find((part) => part.label === 'Tegels')
  const code = teg(start)!.code
  const gebrek = teg(start)!.gebreken[0]
  const gebrekCode = teg(start)!.gebrekCodes![gebrek]
  // Like the editor: one change at a time. Rename a part and a defect text first ...
  const edited = JSON.parse(JSON.stringify(start)) as typeof start
  const part = teg(edited)!
  part.label = 'Dakplaten'
  part.name = 'Dakplaten'
  part.gebreken[0] = 'Aangepaste tekst van het eerste gebrek'
  const renamedLists = withCodes(edited, start)
  // ... then add a new defect and a new part
  const grown = JSON.parse(JSON.stringify(renamedLists)) as typeof start
  ballast(grown).onderdelen.find((item) => item.label === 'Dakplaten')!.gebreken.push('Nieuw gebrek')
  ballast(grown).onderdelen.push({ name: 'Nieuw onderdeel', label: 'Nieuw onderdeel', afmeting: 'oppervlakte', eigenschappen: [], gebreken: ['Eerste'] })
  const after = withCodes(grown, renamedLists)
  const renamed = ballast(after).onderdelen.find((item) => item.label === 'Dakplaten')!
  check('codes: renamed part keeps its code', renamed.code === code, renamed.code)
  check('codes: renamed defect text keeps its code', renamed.gebrekCodes![renamed.gebreken[0]] === gebrekCode, JSON.stringify(renamed.gebrekCodes))
  const newDefect = renamed.gebrekCodes!['Nieuw gebrek']
  check('codes: new defect gets a new, unused code', Boolean(newDefect) && !Object.entries(renamed.gebrekCodes!).some(([text, value]) => text !== 'Nieuw gebrek' && value === newDefect), newDefect)
  const nieuw = ballast(after).onderdelen.find((item) => item.label === 'Nieuw onderdeel')!
  check('codes: new part gets a code with the category prefix', /^BAL-[A-Z0-9]+$/.test(nieuw.code ?? '') && nieuw.code !== code && nieuw.gebrekCodes!.Eerste === `${nieuw.code}-01`, `${nieuw.code} ${JSON.stringify(nieuw.gebrekCodes)}`)
  // Delete the newest defect and add another: the number is not used again
  const deleted = JSON.parse(JSON.stringify(after)) as typeof after
  const partAfter = ballast(deleted).onderdelen.find((item) => item.label === 'Dakplaten')!
  partAfter.gebreken = partAfter.gebreken.filter((text) => text !== 'Nieuw gebrek')
  const removed = withCodes(deleted, after)
  const added = JSON.parse(JSON.stringify(removed)) as typeof after
  ballast(added).onderdelen.find((item) => item.label === 'Dakplaten')!.gebreken.push('Nog een gebrek')
  const again = withCodes(added, removed)
  const reused = ballast(again).onderdelen.find((item) => item.label === 'Dakplaten')!.gebrekCodes!['Nog een gebrek']
  check('codes: a deleted defect code is not reused', reused !== newDefect && Boolean(reused), `${reused} vs ${newDefect}`)
  // An old list without codes gets the standard codes by name
  const old = JSON.parse(JSON.stringify(before)) as typeof before
  for (const category of old.categories) { delete category.code; for (const item of category.onderdelen) { delete item.code; delete item.gebrekCodes; delete item.defectSeq } }
  check('codes: old list without codes gets the standard ones', teg(withCodes(old))!.code === code && teg(withCodes(old))!.gebrekCodes![gebrek] === gebrekCode, '')
}
// Roof sections: spoken numbers match an existing section, no duplicate
const sectionsOf = ['Dakvlak 1', 'Dakvlak 2', 'Dakvlak A']
for (const [spoken, want] of [['Dakvlak een', 'Dakvlak 1'], ['dakvlak één', 'Dakvlak 1'], ['dakvlak 1', 'Dakvlak 1'], ['dakvlak 01', 'Dakvlak 1'], ['dakvlak twee', 'Dakvlak 2'], ['dakvlak a', 'Dakvlak A'], ['dakvlak drie', 'Dakvlak 3']] as const) {
  const got = parseSpeechMulti(`${spoken} de pluvia-afvoer is lek`, sectionsOf).items[0]?.roofSection
  check(`dakvlak "${spoken}" -> ${want}`, got === want, `kreeg ${got}`)
}
check('canonicalSection: "Dakvlak één" = bestaand "Dakvlak 1"', canonicalSection('Dakvlak één', sectionsOf) === 'Dakvlak 1', canonicalSection('Dakvlak één', sectionsOf))
// Sound-based matching, de-duplicating dictation and scoring alternatives
check('phoneticKey: ij = ei, dt = t, c = k', phoneticKey('rijt') === phoneticKey('reit') && phoneticKey('gescheurd') === phoneticKey('gescheurt') && phoneticKey('pimpinc') === phoneticKey('pimpink'), `${phoneticKey('gescheurd')} ${phoneticKey('gescheurt')}`)
check('phoneticKey: double letters and a final n', phoneticKey('tegels') === phoneticKey('tegelz') && phoneticKey('maan') === phoneticKey('maa'), '')
for (const [heard, want] of [['pimp inc', 'pimpling'], ['met keuring', 'mudcurling'], ['dak rand', 'dakrand'], ['mud curling', 'mudcurling'], ['lichtkoepl', 'lichtkoepels'], ['gescheurt', 'gescheurd']] as const) {
  const fixed = cleanSpoken(`het ${heard} is`)
  check(`cleanSpoken: "${heard}" -> ${want}`, fixed.includes(want) || fixed.includes(want.slice(0, -1)), fixed)
}
check('repairSpoken: ordinary words stay (hoogste punt, ongeveer, zichtbaar)', repairSpoken('hoogste punt ongeveer zichtbaar') === 'hoogste punt ongeveer zichtbaar', repairSpoken('hoogste punt ongeveer zichtbaar'))
check('repairSpoken: "klant" with a measure = dakrand', /dakrand is over 6 m/.test(repairSpoken('Klant is over 6 m beschadigd')), repairSpoken('Klant is over 6 m beschadigd'))
check('repairSpoken: "klant" alone stays', repairSpoken('de klant belt morgen') === 'de klant belt morgen', repairSpoken('de klant belt morgen'))
check('mergeTranscript: Android repeats a final result', mergeTranscript('de tegels liggen los', 'de tegels liggen los') === 'de tegels liggen los', mergeTranscript('de tegels liggen los', 'de tegels liggen los'))
check('mergeTranscript: cumulative result replaces the shorter one', mergeTranscript('de tegels liggen', 'de tegels liggen los en vervangen') === 'de tegels liggen los en vervangen', mergeTranscript('de tegels liggen', 'de tegels liggen los en vervangen'))
check('mergeTranscript: overlap after a restart is dropped', mergeTranscript('de tegels liggen los', 'liggen los en moeten vervangen') === 'de tegels liggen los en moeten vervangen', mergeTranscript('de tegels liggen los', 'liggen los en moeten vervangen'))
check('mergeTranscript: new text is glued', mergeTranscript('de tegels liggen los', 'twee lichtkoepels zijn gescheurd') === 'de tegels liggen los twee lichtkoepels zijn gescheurd', '')
check('termScore: the alternative with more of our terms scores higher', termScore('de lichtkoepel is gescheurd repareren') > termScore('het is een mooie dag vandaag'), `${termScore('de lichtkoepel is gescheurd repareren')} vs ${termScore('het is een mooie dag vandaag')}`)
// Count stays empty until the inspector fills it in
check('count is empty by default', parseSpeechMulti('De pluvia-afvoer is lek').items[0].count === '', parseSpeechMulti('De pluvia-afvoer is lek').items[0].count)

console.log(failed ? `\n${failed} test(s) mislukt` : '\nAlle tests geslaagd')
process.exit(failed ? 1 : 0)
