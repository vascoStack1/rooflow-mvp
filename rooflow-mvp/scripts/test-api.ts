// Run with: npm run test:api
// Tests the Baudex API handlers (api/v1/inspections/index.ts, api/v1/inspections/[id].ts, shared logic in api/_lib/baudex.ts) against an in-memory fake of the Supabase client.
import list from '../api/v1/inspections/index.ts'
import detail from '../api/v1/inspections/[id].ts'
import { handle } from '../api/_lib/baudex.ts'

process.env.BAUDEX_API_KEYS = 'test-key-one,test-key-two'
const KEY = 'test-key-one'
const P1 = '11111111-1111-4111-8111-111111111111' // definitief
const P2 = '22222222-2222-4222-8222-222222222222' // te_controleren
const P3 = '33333333-3333-4333-8333-333333333333' // open

type Row = Record<string, any>
const tables: Record<string, Row[]> = {
  inspection_overview: [
    { id: P1, name: 'VvE Damrak', client: 'Beheer BV', address: 'Damrak 1', city: 'Amsterdam', contact: 'A. Jansen', phone: '06', roof_type: 'EPDM', area: 120.5, rgs_referentie: 'RGS-12345', notes: '', inspector_name: 'Jan de Vries', inspector_email: 'jan@x.nl', created_at: '2026-01-02T10:00:00Z', updated_at: '2026-01-03T10:00:00Z', defect_count: 2, definitief_count: 2, status: 'definitief', inspection_date: '2026-01-02' },
    { id: P2, name: 'School De Linde', client: '', address: 'Lindelaan 3', city: 'Purmerend', inspector_name: 'Ellen de Groot', inspector_email: 'ellen@x.nl', created_at: '2026-02-02T10:00:00Z', updated_at: '2026-02-02T10:00:00Z', defect_count: 3, definitief_count: 1, status: 'te_controleren', inspection_date: '2026-02-02' },
    { id: P3, name: 'Loods Noord', client: '', address: 'Buiksloterweg 8', city: 'Amsterdam', inspector_name: '', inspector_email: '', created_at: '2026-03-02T10:00:00Z', updated_at: '2026-03-02T10:00:00Z', defect_count: 0, definitief_count: 0, status: 'open', inspection_date: '2026-03-02' },
  ],
  roof_sections: [{ id: 's1', project_id: P1, name: 'Dakvlak A', position: 0 }, { id: 's2', project_id: P1, name: 'Dakvlak B', position: 1 }],
  defects: [
    { id: 'd1', project_id: P1, roof_section_id: 's1', roof_section_name: 'Dakvlak A', category: 'Doorvoeren', category_code: 'DOV', component_code: 'DOV-LIC', defect_code: 'DOV-LIC-01', component: 'Lichtkoepels', defect: 'De lichtkoepel vertoont scheurvorming', action: 'Vervangen', size: 100, width: 80, unit: 'cm', tags: ['Driewandig', 'Helder'], material: '', brand: '', count: 1, note: 'Kozijn rot', status: 'Definitief', photo_path: `${P1}/d1.jpg`, suggested_type: '', created_at: '2026-01-02T11:00:00Z' },
    { id: 'd2', project_id: P1, roof_section_id: null, roof_section_name: 'Dakvlak C', category: 'Dakvlak plat', component: 'Plooivorming', defect: 'Plooien', action: 'Repareren', size: 12, width: null, unit: 'm²', tags: [], material: 'SBS bitumen', brand: 'Icopal', count: null, note: '', status: 'Definitief', photo_path: null, suggested_type: 'lekt', created_at: '2026-01-02T12:00:00Z' },
    { id: 'd3', project_id: P2, roof_section_id: null, roof_section_name: 'Dakvlak 1', category: 'Ballast', component: 'Grind', defect: 'Vervuild', action: '', size: 0, width: null, unit: '', tags: [], material: '', brand: '', count: 1, note: '', status: 'Te controleren', photo_path: null, suggested_type: '', created_at: '2026-02-02T11:00:00Z' },
  ],
}

// Minimal fake of the query builder the handler uses
let activeTables: Record<string, Row[]> = tables
function fakeClient(): any {
  const from = (table: string) => {
    let rows = [...(activeTables[table] ?? [])]
    let count = 0
    const api: any = {
      select: (_cols: string, opts?: any) => { api._count = opts?.count; return api },
      is: (col: string, v: any) => { rows = rows.filter((r) => (r[col] ?? null) === v); return api },
      limit: (n: number) => { rows = rows.slice(0, n); return api },
      eq: (col: string, v: any) => { rows = rows.filter((r) => r[col] === v); return api },
      in: (col: string, v: any[]) => { rows = rows.filter((r) => v.includes(r[col])); return api },
      gte: (col: string, v: any) => { rows = rows.filter((r) => r[col] >= v); return api },
      lte: (col: string, v: any) => { rows = rows.filter((r) => r[col] <= v); return api },
      or: (expr: string) => {
        const parts = expr.split(',').map((p) => p.match(/^(\w+)\.ilike\.\*(.*)\*$/)!)
        rows = rows.filter((r) => parts.some((m) => String(r[m[1]] ?? '').toLowerCase().includes(m[2].toLowerCase())))
        return api
      },
      order: (col: string, o?: any) => { rows.sort((a, b) => (a[col] > b[col] ? 1 : a[col] < b[col] ? -1 : 0) * (o?.ascending === false ? -1 : 1)); return api },
      range: (from: number, to: number) => { count = rows.length; rows = rows.slice(from, to + 1); return api },
      maybeSingle: () => Promise.resolve({ data: rows[0] ?? null, error: null }),
      then: (resolve: any) => resolve({ data: rows, error: null, count: api._count ? count || rows.length : null }),
    }
    return api
  }
  return {
    from,
    storage: { from: () => ({ createSignedUrls: async (paths: string[]) => ({ data: paths.map((path) => ({ path, signedUrl: `https://signed.example/${path}?token=abc` })), error: null }) }) },
  }
}

async function call(path: string, opts: { key?: string | null; method?: string; header?: string; query?: Record<string, string | string[]>; data?: Record<string, Row[]> } = {}) {
  activeTables = opts.data ?? tables
  const headers: Record<string, string> = {}
  const key = opts.key === undefined ? KEY : opts.key
  if (opts.header) headers.authorization = opts.header
  else if (key) headers.authorization = `Bearer ${key}`
  const res: any = { statusCode: 0, headers: {} as Record<string, any>, body: '', setHeader(n: string, v: any) { this.headers[n.toLowerCase()] = v }, end(b?: string) { this.body = b ?? '' } }
  // Mimics the dispatch of Vercel: /inspections -> index.ts (list), /inspections/<id> -> [id].ts (detail, id in req.query)
  const pathname = path.split('?')[0].replace(/\/$/, '')
  const detailId = /^\/api\/v1\/inspections\/([^/]+)$/.exec(pathname)?.[1]
  const route = pathname === '/api/v1/inspections' ? 'list' : pathname === '/api/v1/gebreken' ? 'catalog' : detailId ? 'detail' : undefined
  const query = opts.query ?? (detailId ? { id: decodeURIComponent(detailId) } : undefined)
  await handle({ method: opts.method ?? 'GET', url: path, query, headers }, res, { client: fakeClient(), route })
  return { status: res.statusCode, headers: res.headers, json: res.body ? JSON.parse(res.body) : null }
}

let failed = 0
const check = (name: string, ok: boolean, detail?: unknown) => {
  if (!ok) failed++
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : `: ${JSON.stringify(detail)}`}`)
}

// authentication
const bare = async (fn: (req: any, res: any) => unknown, url: string) => {
  const res: any = { statusCode: 0, headers: {} as Record<string, any>, body: '', setHeader(n: string, v: any) { this.headers[n.toLowerCase()] = v }, end(b?: string) { this.body = b ?? '' } }
  await fn({ method: 'GET', url, query: undefined, headers: {} }, res)
  return res
}
check('index.ts without key -> 401', (await bare(list, '/api/v1/inspections')).statusCode === 401)
check('[id].ts without key -> 401', (await bare(detail, `/api/v1/inspections/${P1}`)).statusCode === 401)
check('function files export a handler', typeof list === 'function' && typeof detail === 'function', [typeof list, typeof detail])
let r = await call('/api/v1/inspections', { key: null }); check('no key -> 401', r.status === 401 && r.json.error.code === 'unauthorized', r)
r = await call('/api/v1/inspections', { key: 'wrong' }); check('wrong key -> 401', r.status === 401, r)
r = await call('/api/v1/inspections', { header: 'Basic abc' }); check('non-bearer -> 401', r.status === 401, r)
r = await call('/api/v1/inspections', { key: 'test-key-two' }); check('second key works', r.status === 200, r)
r = await call('/api/v1/inspections', { method: 'POST' }); check('POST -> 405 + Allow', r.status === 405 && r.headers.allow === 'GET' && r.json.error.code === 'method_not_allowed', r)
r = await call('/api/v1/inspections', { method: 'OPTIONS' }); check('OPTIONS -> 405, no CORS header', r.status === 405 && !r.headers['access-control-allow-origin'], r.headers)
r = await call('/api/v1/other'); check('unknown endpoint -> 404', r.status === 404 && r.json.error.code === 'not_found', r)

// list
r = await call('/api/v1/inspections'); check('default list: only definitief', r.status === 200 && r.json.data.length === 1 && r.json.data[0].id === P1 && r.json.data[0].status === 'definitief', r.json)
check('list item fields', JSON.stringify(Object.keys(r.json.data[0])) === JSON.stringify(['id', 'projectnaam', 'adres', 'plaats', 'opdrachtgever', 'rgs_referentie', 'inspecteur', 'datum', 'status', 'aantal_gebreken', 'bijgewerkt_op', 'verwijderd', 'verwijderd_op']) && r.json.data[0].inspecteur.naam === 'Jan de Vries' && r.json.data[0].aantal_gebreken === 2 && r.json.data[0].rgs_referentie === 'RGS-12345' && r.json.data[0].bijgewerkt_op === '2026-01-03T10:00:00Z', r.json.data[0])
check('rate limit headers', r.headers['x-ratelimit-limit'] === 60 && typeof r.headers['x-ratelimit-remaining'] === 'number', r.headers)
check('no store / nosniff', r.headers['cache-control'] === 'no-store' && r.headers['x-content-type-options'] === 'nosniff', r.headers)
r = await call('/api/v1/inspections?include=all'); check('include=all: 3 projects', r.json.data.length === 3 && r.json.pagination.total === 3, r.json.pagination)
check('include=all counts all defects', r.json.data.find((d: any) => d.id === P2).aantal_gebreken === 3, r.json.data)
r = await call('/api/v1/inspections?status=te_controleren'); check('status filter overrides default', r.json.data.length === 1 && r.json.data[0].id === P2, r.json)
r = await call('/api/v1/inspections?include=all&inspector=ellen'); check('inspector filter (name or e-mail)', r.json.data.length === 1 && r.json.data[0].id === P2, r.json)
r = await call('/api/v1/inspections?include=all&inspector=jan%40x.nl'); check('inspector by e-mail', r.json.data.length === 1 && r.json.data[0].id === P1, r.json)
r = await call('/api/v1/inspections?include=all&address=amsterdam'); check('address filter (address or city)', r.json.data.length === 2, r.json)
r = await call('/api/v1/inspections?include=all&date=2026-02-02'); check('date filter', r.json.data.length === 1 && r.json.data[0].id === P2, r.json)
r = await call('/api/v1/inspections?include=all&from=2026-02-01&to=2026-03-31'); check('from/to filter', r.json.data.length === 2, r.json)
r = await call('/api/v1/inspections?include=all&limit=1&offset=1'); check('pagination', r.json.data.length === 1 && r.json.pagination.limit === 1 && r.json.pagination.offset === 1 && r.json.pagination.total === 3, r.json.pagination)
r = await call('/api/v1/inspections?limit=101'); check('limit > 100 -> 400', r.status === 400 && r.json.error.code === 'invalid_parameter', r.json)
r = await call('/api/v1/inspections?date=31-01-2026'); check('bad date -> 400', r.status === 400, r.json)
r = await call('/api/v1/inspections?date=2026-02-30'); check('impossible date -> 400', r.status === 400, r.json)
r = await call('/api/v1/inspections?status=bogus'); check('bad status -> 400', r.status === 400, r.json)
r = await call('/api/v1/inspections?include=nope'); check('bad include -> 400', r.status === 400, r.json)
r = await call('/api/v1/inspections?include=all&inspector=%2C%28%29%2A'); check('filter syntax characters are harmless', r.status === 200, r.json)

// updated_since (bijgewerkt_op of the inspection)
r = await call('/api/v1/inspections?include=all&updated_since=2026-02-01'); check('updated_since date: projects updated from that day', r.json.data.length === 2 && !r.json.data.some((x: any) => x.id === P1), r.json)
r = await call('/api/v1/inspections?include=all&updated_since=2026-02-02T10:00:00Z'); check('updated_since date-time (inclusive)', r.json.data.length === 2, r.json)
r = await call('/api/v1/inspections?include=all&updated_since=2026-02-02T10:00:01Z'); check('updated_since date-time (just after)', r.json.data.length === 1 && r.json.data[0].id === P3, r.json)
r = await call('/api/v1/inspections?include=all&updated_since=2026-02-02T12:00:00%2B02:00'); check('updated_since with offset +02:00', r.json.data.length === 2, r.json)
r = await call('/api/v1/inspections?include=all&updated_since=2026-02-02T12:00:00 02:00'); check('updated_since with a "+" that became a space', r.status === 200 && r.json.data.length === 2, r.json)
r = await call('/api/v1/inspections?updated_since=gisteren'); check('bad updated_since -> 400', r.status === 400 && r.json.error.code === 'invalid_parameter', r.json)

// detail
r = await call(`/api/v1/inspections/${P1}`)
const d = r.json?.data
check('detail 200', r.status === 200 && d.id === P1 && d.projectnaam === 'VvE Damrak' && d.oppervlakte_m2 === 120.5, r.json)
check('detail: rgs_referentie and bijgewerkt_op', d.rgs_referentie === 'RGS-12345' && d.bijgewerkt_op === '2026-01-03T10:00:00Z', [d.rgs_referentie, d.bijgewerkt_op])
check('detail: roof sections (incl. one without a row)', d.dakvlakken.map((s: any) => s.naam).join() === 'Dakvlak A,Dakvlak B,Dakvlak C', d.dakvlakken.map((s: any) => s.naam))
const lk = d.dakvlakken[0].gebreken[0]
check('defect fields', lk.categorie === 'Doorvoeren' && lk.onderdeel === 'Lichtkoepels' && lk.actie === 'Vervangen' && lk.eigenschappen.join() === 'Driewandig,Helder' && lk.opmerking === 'Kozijn rot' && lk.status === 'definitief', lk)
check('defect codes', lk.categorie_code === 'DOV' && lk.onderdeel_code === 'DOV-LIC' && lk.gebrek_code === 'DOV-LIC-01', lk)
check('measures lengte x breedte', lk.afmetingen.type === 'lengte_x_breedte' && lk.afmetingen.lengte.eenheid === 'cm' && lk.afmetingen.breedte.waarde === 80, lk.afmetingen)
const plooi = d.dakvlakken[2].gebreken[0]
check('measures oppervlakte + material/brand + suggestion', plooi.afmetingen.type === 'oppervlakte' && plooi.afmetingen.oppervlakte.eenheid === 'm2' && plooi.materiaal === 'SBS bitumen' && plooi.merk === 'Icopal' && plooi.voorgesteld_type === 'lekt', plooi)
check('no codes -> null, count empty -> aantal null', d.dakvlakken[2].gebreken[0].gebrek_code === null && d.dakvlakken[2].gebreken[0].aantal === null && lk.aantal === 1, [d.dakvlakken[2].gebreken[0].gebrek_code, d.dakvlakken[2].gebreken[0].aantal, lk.aantal])
check('signed photo url', lk.foto_url === `https://signed.example/${P1}/d1.jpg?token=abc` && plooi.foto_url === null, lk.foto_url)
r = await call(`/api/v1/inspections/${P2}`); check('non-definitief detail -> 404 by default', r.status === 404 && r.json.error.code === 'not_found', r.json)
r = await call(`/api/v1/inspections/${P2}?include=all`); check('include=all detail', r.status === 200 && r.json.data.dakvlakken[0].gebreken.length === 1 && r.json.data.dakvlakken[0].gebreken[0].afmetingen.type === 'geen', r.json)
// include=all: every inspection from the list can be fetched, also without defects or with defects that are not final
r = await call('/api/v1/inspections?include=all')
for (const item of r.json.data) {
  const one = await call(`/api/v1/inspections/${item.id}?include=all`)
  check(`include=all: list id ${item.id.slice(0, 4)} (${item.status}) has a detail`, one.status === 200 && one.json.data.id === item.id, one.json)
}
r = await call(`/api/v1/inspections/${P3}?include=all`); check('open inspection without defects: 200, empty roof sections', r.status === 200 && r.json.data.status === 'open' && r.json.data.aantal_gebreken === 0 && r.json.data.dakvlakken.length === 0, r.json)
r = await call(`/api/v1/inspections/${P3}`); check('open inspection without include -> 404 not_found (not final)', r.status === 404 && r.json.error.code === 'not_found' && /definitief/.test(r.json.error.message), r.json)
r = await call(`/api/v1/inspections/${P3.toUpperCase()}?include=ALL`); check('uppercase id and include=ALL work', r.status === 200, r.json)
r = await call(`/api/v1/inspections/${P3}/?include=all`); check('trailing slash works', r.status === 200, r.json)
r = await call('/api/v1/inspections/x?include=all', { query: { id: P3, include: 'all' } }); check('id and include from req.query (Vercel [id].ts)', r.status === 200 && r.json.data.id === P3, r.json)
r = await call('/api/v1/inspections/not-a-uuid'); check('bad id -> 400', r.status === 400, r.json)
r = await call('/api/v1/inspections/99999999-9999-4999-8999-999999999999'); check('unknown id -> 404', r.status === 404, r.json)

// ---- Round 3: catalog, soft delete, updated_since lifts the status filter
const P4 = '44444444-4444-4444-8444-444444444444' // deleted project
const P5 = '55555555-5555-4555-8555-555555555555' // was definitief, now te_controleren, has a deleted roof section and defect
const v3: Record<string, Row[]> = JSON.parse(JSON.stringify(tables))
v3.inspection_overview.push(
  { id: P4, name: 'Verwijderd project', address: 'Oudeweg 1', city: 'Edam', inspector_name: '', inspector_email: '', created_at: '2026-03-01T10:00:00Z', updated_at: '2026-03-10T10:00:00+00:00', deleted_at: '2026-03-10T10:00:00+00:00', defect_count: 0, definitief_count: 0, status: 'open', inspection_date: '2026-03-01' },
  { id: P5, name: 'Kozijn Noord', address: 'Noordlaan 5', city: 'Hoorn', inspector_name: 'Jan de Vries', inspector_email: 'jan@x.nl', created_at: '2026-03-20T10:00:00Z', updated_at: '2026-04-01T10:00:00+00:00', deleted_at: null, defect_count: 2, definitief_count: 1, status: 'te_controleren', inspection_date: '2026-03-20' },
)
v3.roof_sections.push(
  { id: 's5', project_id: P5, name: 'Dakvlak 1', position: 0, deleted_at: null },
  { id: 's6', project_id: P5, name: 'Dakvlak 2', position: 1, deleted_at: '2026-03-25T10:00:00+00:00' },
)
const base = { category: 'Doorvoeren', component: 'Ventilatoren', action: '', size: 0, width: null, unit: '', tags: [], material: '', brand: '', count: null, note: '', photo_path: null, suggested_type: '', source: 'vast' }
v3.defects.push(
  { ...base, id: 'd5', project_id: P5, roof_section_id: 's5', roof_section_name: 'Dakvlak 1', defect: 'Defect', status: 'Definitief', created_at: '2026-03-20T11:00:00Z', deleted_at: null },
  { ...base, id: 'd6', project_id: P5, roof_section_id: 's5', roof_section_name: 'Dakvlak 1', defect: 'Nieuw defect', status: 'Te controleren', created_at: '2026-03-21T11:00:00Z', deleted_at: null },
  { ...base, id: 'd7', project_id: P5, roof_section_id: 's6', roof_section_name: 'Dakvlak 2', defect: 'Weggehaald', status: 'Definitief', created_at: '2026-03-22T11:00:00Z', deleted_at: '2026-03-25T10:00:00+00:00' },
)
r = await call('/api/v1/inspections?include=all', { data: v3 }); check('deleted project is hidden without updated_since', r.json.data.length === 4 && !r.json.data.some((x: any) => x.id === P4), r.json.data.map((x: any) => x.id))
r = await call('/api/v1/inspections', { data: v3 }); check('default list: still only definitief (P5 is no longer)', r.json.data.length === 1 && r.json.data[0].id === P1, r.json.data.map((x: any) => x.id))
r = await call('/api/v1/inspections?updated_since=2026-03-01', { data: v3 })
check('updated_since: deleted project comes back with verwijderd + verwijderd_op', r.json.data.some((x: any) => x.id === P4 && x.verwijderd === true && x.verwijderd_op === '2026-03-10T10:00:00+00:00'), r.json.data)
check('updated_since: no longer definitief comes back with its current status', r.json.data.some((x: any) => x.id === P5 && x.status === 'te_controleren' && x.verwijderd === false && x.aantal_gebreken === 2), r.json.data)
r = await call(`/api/v1/inspections/${P5}`, { data: v3 }); check('detail P5 without include: 404 (not definitief)', r.status === 404, r.json)
r = await call(`/api/v1/inspections/${P5}?include=all`, { data: v3 })
check('detail include=all: deleted section and defect stay hidden', r.status === 200 && r.json.data.dakvlakken.length === 1 && r.json.data.aantal_gebreken === 2 && !JSON.stringify(r.json).includes('Weggehaald'), r.json)
r = await call(`/api/v1/inspections/${P5}?updated_since=2026-03-01`, { data: v3 })
const deletedSection = r.json?.data?.dakvlakken?.find((x: any) => x.verwijderd)
check('detail updated_since: deleted roof section and defect are reported as verwijderd', r.status === 200 && deletedSection?.naam === 'Dakvlak 2' && deletedSection.verwijderd_op === '2026-03-25T10:00:00+00:00' && deletedSection.gebreken[0]?.verwijderd === true && r.json.data.aantal_gebreken === 2, r.json)
r = await call(`/api/v1/inspections/${P5}?updated_since=2026-04-01`, { data: v3 }); check('detail updated_since: deletions before that moment are left out', r.status === 200 && r.json.data.dakvlakken.every((x: any) => !x.verwijderd), r.json)
r = await call(`/api/v1/inspections/${P4}`, { data: v3 }); check('deleted project detail -> 404', r.status === 404, r.json)
r = await call(`/api/v1/inspections/${P4}?updated_since=2026-03-01`, { data: v3 }); check('deleted project detail with updated_since -> verwijderd true', r.status === 200 && r.json.data.verwijderd === true && r.json.data.verwijderd_op === '2026-03-10T10:00:00+00:00', r.json)

// GET /api/v1/gebreken
const catalogRows = { ...tables, lists: [] as Row[] }
r = await call('/api/v1/gebreken', { data: catalogRows }); const cat = r.json?.data
const ballast = cat?.categorieen?.find((c: any) => c.code === 'BAL')
const tegels = ballast?.onderdelen?.find((o: any) => o.code === 'BAL-TEG')
check('gebreken: defaults when no lists row (codes, names, measure)', r.status === 200 && ballast?.naam === 'Ballast' && tegels?.naam === 'Tegels' && tegels.measure === 'count' && tegels.afmetingen === 'oppervlakte' && /^BAL-TEG-\d\d$/.test(tegels.gebreken[0].code) && cat.bijgewerkt_op === null, r.json)
r = await call('/api/v1/gebreken', { data: { ...tables, lists: [{ id: 'x', updated_at: '2026-05-01T10:00:00+00:00', data: { actions: ['Vervangen'], categories: [{ name: 'Ballast', code: 'BAL', onderdelen: [{ label: 'Dakplaten', code: 'BAL-TEG', measure: 'count', afmeting: 'lengte', eigenschappen: [], gebreken: ['Nieuw', 'Oud'], gebrekCodes: { Nieuw: 'BAL-TEG-09' } }] }] } }] } })
check('gebreken: saved list wins, renamed part keeps code, bijgewerkt_op, code per text (missing -> null)', r.json.data.bijgewerkt_op === '2026-05-01T10:00:00+00:00' && r.json.data.categorieen[0].onderdelen[0].naam === 'Dakplaten' && r.json.data.categorieen[0].onderdelen[0].code === 'BAL-TEG' && r.json.data.categorieen[0].onderdelen[0].gebreken[0].code === 'BAL-TEG-09' && r.json.data.categorieen[0].onderdelen[0].afmetingen === 'lengte' && r.json.data.acties[0] === 'Vervangen', r.json)
r = await call('/api/v1/gebreken', { key: null }); check('gebreken needs the Bearer key', r.status === 401, r.json)
r = await call('/api/v1/gebreken', { method: 'POST' }); check('gebreken: POST -> 405', r.status === 405, r.json)
r = await call('/api/v1/gebreken/extra'); check('gebreken/extra -> 404', r.status === 404, r.json)
{
  // The generated copy for the API must match the source list
  const { readFileSync } = await import('node:fs')
  const { DEFAULT_LISTS } = await import('../api/_lib/default-lists.ts')
  const source = JSON.parse(readFileSync(new URL('../src/data/gebreken.json', import.meta.url), 'utf-8'))
  delete source.bron
  check('api/_lib/default-lists.ts matches src/data/gebreken.json (run npm run gen:api-defaults)', JSON.stringify(DEFAULT_LISTS) === JSON.stringify(source), 'verschillen')
}

// rate limit: 60 per minute per key (a fixed clock, so the window does not move)
const now = () => 1_000_000
let last: any
for (let i = 0; i < 62; i++) {
  const res: any = { statusCode: 0, headers: {}, setHeader(n: string, v: any) { this.headers[n.toLowerCase()] = v }, end(b?: string) { this.body = b } }
  await handle({ method: 'GET', url: '/api/v1/inspections', headers: { authorization: 'Bearer test-key-two' } }, res, { client: fakeClient(), now })
  last = res
}
check('61st request in a minute -> 429 + Retry-After', last.statusCode === 429 && JSON.parse(last.body).error.code === 'rate_limited' && Number(last.headers['retry-after']) > 0, last.body)

console.log(failed ? `\n${failed} test(s) mislukt` : '\nAlle tests geslaagd')
process.exit(failed ? 1 : 0)
