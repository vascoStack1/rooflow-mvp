// Run with: npm run gen:api-defaults. Copies src/data/gebreken.json (without "bron") into api/_lib/default-lists.ts.
import { readFileSync, writeFileSync } from 'node:fs'
const data = JSON.parse(readFileSync(new URL('../src/data/gebreken.json', import.meta.url), 'utf-8'))
delete data.bron
writeFileSync(new URL('../api/_lib/default-lists.ts', import.meta.url), `// Generated from src/data/gebreken.json (npm run gen:api-defaults). The API serves this list when nobody has saved their own\n// version in the lists table yet. test:api checks that it still matches the source file.\n// eslint-disable-next-line @typescript-eslint/no-explicit-any\nexport const DEFAULT_LISTS: any = ${JSON.stringify(data, null, 1)}\n`)
