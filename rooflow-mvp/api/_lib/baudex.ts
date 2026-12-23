// Read-only API for Baudex (Active Collective): GET /api/v1/inspections and GET /api/v1/inspections/{id}.
// Shared logic for the two functions api/v1/inspections/index.ts (list) and api/v1/inspections/[id].ts (detail).
// This folder starts with an underscore, so Vercel does not publish it as a route.
// Documentation: docs/baudex-api.md and openapi.yaml.
//
// Environment variables (Vercel, never VITE_-prefixed, never in the frontend):
//   SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, BAUDEX_API_KEYS (comma separated list of valid keys)
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { createHash, timingSafeEqual } from 'node:crypto'
import { DEFAULT_LISTS } from './default-lists.js'

type Req = { method?: string; url?: string; query?: Record<string, string | string[] | undefined>; headers: Record<string, string | string[] | undefined> }
type Res = { statusCode: number; setHeader(name: string, value: string | number): unknown; end(body?: string): unknown }
type Row = Record<string, any> // eslint-disable-line @typescript-eslint/no-explicit-any

const BUCKET = 'defect-photos'
const SIGNED_URL_SECONDS = 3600
const RATE_LIMIT = 60
const RATE_WINDOW_MS = 60_000
const DEFAULT_LIMIT = 25
const MAX_LIMIT = 100

// ---------------------------------------------------------------------------------------------
// Responses
// ---------------------------------------------------------------------------------------------

function send(res: Res, status: number, body: unknown, headers: Record<string, string | number> = {}) {
  res.statusCode = status
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  res.setHeader('Cache-Control', 'no-store')
  res.setHeader('X-Content-Type-Options', 'nosniff')
  for (const [name, value] of Object.entries(headers)) res.setHeader(name, value)
  res.end(JSON.stringify(body))
}

const fail = (res: Res, status: number, code: string, message: string, headers: Record<string, string | number> = {}) =>
  send(res, status, { error: { code, message } }, headers)

// ---------------------------------------------------------------------------------------------
// Authentication (Bearer key, timing-safe) and rate limit (per key, in memory per server instance)
// ---------------------------------------------------------------------------------------------

const sha = (value: string) => createHash('sha256').update(value).digest()

/** Returns an identifier for the key when it is valid, otherwise null. Every configured key is compared. */
function authenticate(req: Req): string | null {
  const header = req.headers['authorization']
  const value = Array.isArray(header) ? header[0] : header
  const match = /^Bearer\s+(\S+)\s*$/i.exec(value ?? '')
  const keys = (process.env.BAUDEX_API_KEYS ?? '').split(',').map((key) => key.trim()).filter(Boolean)
  const given = sha(match?.[1] ?? '')
  let valid = false
  for (const key of keys) {
    // Hashing first gives both sides the same length, so timingSafeEqual cannot throw and the length does not leak
    if (timingSafeEqual(given, sha(key))) valid = true
  }
  return match && valid ? given.toString('hex').slice(0, 16) : null
}

const windows = new Map<string, { start: number; count: number }>()

function rateLimit(keyId: string, now: number) {
  const current = windows.get(keyId)
  if (!current || now - current.start >= RATE_WINDOW_MS) windows.set(keyId, { start: now, count: 1 })
  else current.count++
  const state = windows.get(keyId) as { start: number; count: number }
  const resetSeconds = Math.max(1, Math.ceil((state.start + RATE_WINDOW_MS - now) / 1000))
  return { ok: state.count <= RATE_LIMIT, remaining: Math.max(0, RATE_LIMIT - state.count), resetSeconds }
}

// ---------------------------------------------------------------------------------------------
// Parameters
// ---------------------------------------------------------------------------------------------

const STATUSES = ['open', 'te_controleren', 'gecontroleerd', 'definitief']
const DEFECT_STATUS_CODE: Record<string, string> = { 'Te controleren': 'te_controleren', Gecontroleerd: 'gecontroleerd', Definitief: 'definitief' }
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

class ParamError extends Error {}

function isDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const date = new Date(`${value}T00:00:00Z`)
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value
}

function dateParam(params: URLSearchParams, name: string): string | undefined {
  const value = params.get(name)
  if (value === null || value === '') return undefined
  if (!isDate(value)) throw new ParamError(`Parameter '${name}' moet een datum zijn in het formaat YYYY-MM-DD.`)
  return value
}

/** A date or a date-time (ISO 8601, e.g. 2026-12-01 or 2026-12-01T10:30:00Z), returned as an ISO timestamp. */
function dateTimeParam(params: URLSearchParams, name: string): string | undefined {
  const raw = params.get(name)
  if (raw === null || raw === '') return undefined
  // A "+" in a query string arrives as a space ("...T10:00:00 02:00"): put it back
  const value = raw.trim().replace(/^(\d{4}-\d{2}-\d{2}T[\d:.]+) (\d{2}:?\d{2})$/, '$1+$2')
  const match = /^(\d{4}-\d{2}-\d{2})(?:T(\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?)(Z|[+-]\d{2}:?\d{2})?)?$/i.exec(value)
  const zone = (match?.[3] ?? 'Z').replace(/^([+-]\d{2})(\d{2})$/, '$1:$2')
  const date = match ? new Date(match[2] ? `${match[1]}T${match[2]}${zone}` : `${match[1]}T00:00:00Z`) : null
  if (!date || Number.isNaN(date.getTime())) {
    throw new ParamError(`Parameter '${name}' moet een datum of datum met tijd zijn in ISO 8601, bijvoorbeeld 2026-12-01 of 2026-12-01T10:30:00Z.`)
  }
  return date.toISOString()
}

function intParam(params: URLSearchParams, name: string, fallback: number, min: number, max: number): number {
  const value = params.get(name)
  if (value === null || value === '') return fallback
  if (!/^\d+$/.test(value) || Number(value) < min || Number(value) > max) throw new ParamError(`Parameter '${name}' moet een geheel getal zijn van ${min} t/m ${max}.`)
  return Number(value)
}

/** Free text for a PostgREST ilike filter: characters that have a meaning in the filter syntax are removed. */
const searchText = (value: string) => value.replace(/[,()*%\\:"']/g, ' ').trim()

// ---------------------------------------------------------------------------------------------
// Mapping rows to the public format
// ---------------------------------------------------------------------------------------------

const inspector = (row: Row) => ({ naam: row.inspector_name || null, email: row.inspector_email || null })

function measures(row: Row) {
  const size = Number(row.size ?? 0)
  const width = row.width == null ? null : Number(row.width)
  const unit = String(row.unit ?? '')
  if (width !== null) return { type: 'lengte_x_breedte', lengte: { waarde: size, eenheid: unit === 'cm' ? 'cm' : 'm' }, breedte: { waarde: width, eenheid: unit === 'cm' ? 'cm' : 'm' } }
  if (size > 0 && unit === 'm²') return { type: 'oppervlakte', oppervlakte: { waarde: size, eenheid: 'm2' } }
  if (size > 0) return { type: 'lengte', lengte: { waarde: size, eenheid: 'm' } }
  return { type: 'geen' }
}

function defectOut(row: Row, photoUrls: Map<string, string>) {
  return {
    id: row.id,
    categorie: row.category,
    categorie_code: row.category_code || null,
    onderdeel: row.component || null,
    onderdeel_code: row.component_code || null,
    gebrek: row.defect || null,
    gebrek_code: row.defect_code || null,
    actie: row.action || null,
    afmetingen: measures(row),
    eigenschappen: Array.isArray(row.tags) ? row.tags : [],
    materiaal: row.material || null,
    merk: row.brand || null,
    aantal: row.count ?? null,
    opmerking: row.note || null,
    status: DEFECT_STATUS_CODE[row.status] ?? row.status,
    voorgesteld_type: row.suggested_type || null,
    foto_url: row.photo_path ? photoUrls.get(row.photo_path) ?? null : null,
    aangemaakt_op: row.created_at,
    verwijderd: Boolean(row.deleted_at),
    verwijderd_op: row.deleted_at ?? null,
  }
}

// ---------------------------------------------------------------------------------------------
// Endpoints
// ---------------------------------------------------------------------------------------------

function includeAll(params: URLSearchParams): boolean {
  const value = (params.get('include') ?? '').trim().toLowerCase()
  if (value && value !== 'all') throw new ParamError("Parameter 'include' kent alleen de waarde 'all'.")
  return value === 'all'
}

async function listInspections(client: SupabaseClient, params: URLSearchParams, res: Res) {
  const updatedSince = dateTimeParam(params, 'updated_since')
  // With updated_since the status filter is lifted: an inspection that is no longer definitief comes back with its current status
  const all = includeAll(params) || Boolean(updatedSince)
  const limit = intParam(params, 'limit', DEFAULT_LIMIT, 1, MAX_LIMIT)
  const offset = intParam(params, 'offset', 0, 0, 1_000_000)
  const date = dateParam(params, 'date')
  const from = dateParam(params, 'from')
  const to = dateParam(params, 'to')
  const statusParam = params.get('status')
  const statuses = statusParam ? statusParam.split(',').map((item) => item.trim()).filter(Boolean) : []
  if (statuses.some((item) => !STATUSES.includes(item))) throw new ParamError(`Parameter 'status' moet een of meer van deze waarden zijn: ${STATUSES.join(', ')}.`)

  let query = client.from('inspection_overview').select('*', { count: 'exact' })
  // Default: only finished (definitief) inspections. An explicit status or include=all lifts that.
  if (statuses.length) query = query.in('status', statuses)
  else if (!all) query = query.eq('status', 'definitief')
  if (date) query = query.eq('inspection_date', date)
  if (from) query = query.gte('inspection_date', from)
  if (to) query = query.lte('inspection_date', to)
  // Deleted inspections are only reported to someone who follows the changes (updated_since)
  if (updatedSince) query = query.gte('updated_at', updatedSince)
  else query = query.is('deleted_at', null)
  const who = searchText(params.get('inspector') ?? '')
  if (who) query = query.or(`inspector_name.ilike.*${who}*,inspector_email.ilike.*${who}*`)
  const where = searchText(params.get('address') ?? '')
  if (where) query = query.or(`address.ilike.*${where}*,city.ilike.*${where}*`)

  const { data, error, count } = await query.order('inspection_date', { ascending: false }).order('id').range(offset, offset + limit - 1)
  if (error) throw error
  const onlyFinal = !all && !statuses.length
  send(res, 200, {
    data: (data ?? []).map((row: Row) => ({
      id: row.id,
      projectnaam: row.name,
      adres: row.address || null,
      plaats: row.city || null,
      opdrachtgever: row.client || null,
      rgs_referentie: row.rgs_referentie || null,
      inspecteur: inspector(row),
      datum: row.inspection_date,
      status: row.status,
      aantal_gebreken: onlyFinal ? row.definitief_count : row.defect_count,
      bijgewerkt_op: row.updated_at,
      verwijderd: Boolean(row.deleted_at),
      verwijderd_op: row.deleted_at ?? null,
    })),
    pagination: { limit, offset, total: count ?? (data ?? []).length },
  })
}

async function getInspection(client: SupabaseClient, rawId: string, params: URLSearchParams, res: Res) {
  const updatedSince = dateTimeParam(params, 'updated_since')
  const all = includeAll(params) || Boolean(updatedSince)
  if (!UUID.test(rawId)) throw new ParamError("De id van een inspectie is een UUID.")
  const id = rawId.toLowerCase()

  // include=all lifts the status filter: also inspections without defects and with defects that are not final
  const { data: project, error } = await client.from('inspection_overview').select('*').eq('id', id).maybeSingle()
  if (error) throw error
  if (!project || (project.deleted_at && !updatedSince)) return fail(res, 404, 'not_found', 'Inspectie niet gevonden.')
  if (!all && project.status !== 'definitief') {
    return fail(res, 404, 'not_found', 'Deze inspectie is nog niet definitief. Gebruik ?include=all voor niet-definitieve inspecties.')
  }

  // Deleted roof sections and defects are only reported together with updated_since, and only when they were deleted since then
  const keep = (row: Row) => !row.deleted_at || Boolean(updatedSince && Date.parse(String(row.deleted_at)) >= Date.parse(updatedSince))
  let sectionQuery = client.from('roof_sections').select('id,name,position,deleted_at').eq('project_id', id)
  let defectQuery = client.from('defects').select('*').eq('project_id', id)
  if (!updatedSince) {
    sectionQuery = sectionQuery.is('deleted_at', null)
    defectQuery = defectQuery.is('deleted_at', null)
  }
  if (!all) defectQuery = defectQuery.eq('status', 'Definitief')
  const sections = await sectionQuery.order('position')
  if (sections.error) throw sections.error
  const defects = await defectQuery.order('created_at')
  if (defects.error) throw defects.error
  const rows = ((defects.data ?? []) as Row[]).filter(keep)

  // Photos live in a private bucket: signed URLs, valid for one hour
  const photoUrls = new Map<string, string>()
  const paths = [...new Set(rows.map((row) => row.photo_path).filter(Boolean))] as string[]
  if (paths.length) {
    const signed = await client.storage.from(BUCKET).createSignedUrls(paths, SIGNED_URL_SECONDS)
    for (const item of signed.data ?? []) if (item.signedUrl && item.path) photoUrls.set(item.path, item.signedUrl)
  }

  // Group the defects by roof section (the name is kept on the defect, also when the section was removed)
  type Group = { id: string | null; naam: string; verwijderd: boolean; verwijderd_op: string | null; gebreken: unknown[] }
  const bySection = new Map<string, Group>()
  for (const section of ((sections.data ?? []) as Row[]).filter(keep)) {
    const key = section.deleted_at ? `deleted:${section.id}` : section.name
    bySection.set(key, { id: section.id, naam: section.name, verwijderd: Boolean(section.deleted_at), verwijderd_op: section.deleted_at ?? null, gebreken: [] })
  }
  for (const row of rows) {
    const name = row.roof_section_name || 'Zonder dakvlak'
    const deletedGroup = [...bySection.entries()].find(([key, group]) => key.startsWith('deleted:') && group.naam === name && (group.id === row.roof_section_id || !bySection.has(name)))
    const group: Group = bySection.get(name) ?? deletedGroup?.[1] ?? { id: row.roof_section_id ?? null, naam: name, verwijderd: false, verwijderd_op: null, gebreken: [] }
    group.gebreken.push(defectOut(row, photoUrls))
    if (!deletedGroup || bySection.has(name)) bySection.set(name, group)
  }

  send(res, 200, {
    data: {
      id: project.id,
      projectnaam: project.name,
      opdrachtgever: project.client || null,
      adres: project.address || null,
      plaats: project.city || null,
      contactpersoon: project.contact || null,
      telefoon: project.phone || null,
      daktype: project.roof_type || null,
      oppervlakte_m2: project.area == null ? null : Number(project.area),
      rgs_referentie: project.rgs_referentie || null,
      notities: project.notes || null,
      inspecteur: inspector(project),
      datum: project.inspection_date,
      status: project.status,
      aantal_gebreken: rows.filter((row) => !row.deleted_at).length,
      aangemaakt_op: project.created_at,
      bijgewerkt_op: project.updated_at,
      verwijderd: Boolean(project.deleted_at),
      verwijderd_op: project.deleted_at ?? null,
      dakvlakken: [...bySection.values()],
    },
  })
}

// GET /api/v1/gebreken: the current list of categories > parts > defects with their fixed codes
const MEASURE_TYPE: Record<string, string> = { lxb: 'lengte_x_breedte', oppervlakte: 'oppervlakte', lengte: 'lengte', geen: 'geen' }

async function listCatalog(client: SupabaseClient, res: Res) {
  const { data, error } = await client.from('lists').select('data,updated_at').limit(1)
  if (error) throw error
  const row = ((data ?? []) as Row[])[0]
  const lists: Row = row?.data ?? DEFAULT_LISTS
  // A list that was saved before the codes existed: the standard codes by name
  const standard = new Map<string, Row>((DEFAULT_LISTS.categories as Row[]).map((category) => [category.name, category]))
  send(res, 200, {
    data: {
      bijgewerkt_op: row?.updated_at ?? null,
      categorieen: ((lists.categories ?? []) as Row[]).map((category) => {
        const fixed = standard.get(category.name)
        return {
          code: category.code ?? fixed?.code ?? null,
          naam: category.name,
          onderdelen: ((category.onderdelen ?? []) as Row[]).map((part) => {
            const fixedPart = (fixed?.onderdelen as Row[] | undefined)?.find((item) => item.label === part.label)
            const codes: Record<string, string> = { ...(fixedPart?.gebrekCodes ?? {}), ...(part.gebrekCodes ?? {}) }
            return {
              code: part.code ?? fixedPart?.code ?? null,
              naam: part.label,
              measure: part.measure === 'count' ? 'count' : null,
              afmetingen: MEASURE_TYPE[part.afmeting] ?? 'geen',
              eigenschappen: part.eigenschappen ?? [],
              gebreken: ((part.gebreken ?? []) as string[]).map((text) => ({ code: codes[text] ?? null, tekst: text })),
            }
          }),
        }
      }),
      acties: lists.actions ?? lists.acties ?? [],
    },
  })
}

// ---------------------------------------------------------------------------------------------
// Entry point
// ---------------------------------------------------------------------------------------------

export type Route = 'list' | 'detail' | 'catalog'
export type { Req, Res }

// route: set by the two function files. Without it (tests) the route is taken from the URL path.
export async function handle(req: Req, res: Res, deps: { client?: SupabaseClient; now?: () => number; route?: Route } = {}) {
  try {
    const keyId = authenticate(req)
    if (!keyId) return fail(res, 401, 'unauthorized', "Ongeldige of ontbrekende API-sleutel. Stuur de header 'Authorization: Bearer <sleutel>'.", { 'WWW-Authenticate': 'Bearer' })

    const limit = rateLimit(keyId, (deps.now ?? Date.now)())
    const rateHeaders = { 'X-RateLimit-Limit': RATE_LIMIT, 'X-RateLimit-Remaining': limit.remaining, 'X-RateLimit-Reset': limit.resetSeconds }
    res.setHeader('X-RateLimit-Limit', rateHeaders['X-RateLimit-Limit'])
    res.setHeader('X-RateLimit-Remaining', rateHeaders['X-RateLimit-Remaining'])
    res.setHeader('X-RateLimit-Reset', rateHeaders['X-RateLimit-Reset'])
    if (!limit.ok) return fail(res, 429, 'rate_limited', `Maximaal ${RATE_LIMIT} verzoeken per minuut per sleutel.`, { 'Retry-After': limit.resetSeconds })

    if (req.method !== 'GET') return fail(res, 405, 'method_not_allowed', 'Alleen GET is toegestaan.', { Allow: 'GET' })

    const url = new URL(req.url ?? '/', 'http://localhost')
    const queryValue = (name: string) => {
      const value = req.query?.[name]
      return Array.isArray(value) ? value[0] : value
    }
    let segments: string[]
    if (deps.route === 'list') segments = ['inspections']
    else if (deps.route === 'catalog') segments = ['gebreken']
    else if (deps.route === 'detail') {
      // The id is the dynamic segment [id]: req.query.id on Vercel, else the last part of the path
      const last = url.pathname.split('/').filter(Boolean).pop()
      segments = ['inspections', queryValue('id') ?? decodeURIComponent(last ?? '')]
    } else {
      const fromUrl = url.pathname.replace(/^\/api\/v1\/?/, '').split('/').filter(Boolean).map((part) => decodeURIComponent(part))
      segments = fromUrl
    }
    for (const [name, value] of Object.entries(req.query ?? {})) {
      if (name !== 'path' && name !== 'id' && value !== undefined && !url.searchParams.has(name)) url.searchParams.set(name, Array.isArray(value) ? value[0] : value)
    }
    if (!['inspections', 'gebreken'].includes(segments[0]) || segments.length > (segments[0] === 'gebreken' ? 1 : 2)) return fail(res, 404, 'not_found', 'Onbekend endpoint. Beschikbaar: /api/v1/inspections, /api/v1/inspections/{id} en /api/v1/gebreken.')

    let client = deps.client
    if (!client) {
      const supabaseUrl = process.env.SUPABASE_URL
      const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY
      if (!supabaseUrl || !serviceKey) return fail(res, 500, 'server_error', 'De server is niet volledig ingesteld.')
      client = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } })
    }

    if (segments[0] === 'gebreken') await listCatalog(client, res)
    else if (segments.length === 1) await listInspections(client, url.searchParams, res)
    else await getInspection(client, segments[1], url.searchParams, res)
  } catch (error) {
    if (error instanceof ParamError) return fail(res, 400, 'invalid_parameter', error.message)
    // Details stay in the server log, not in the response
    console.error('baudex-api', error)
    return fail(res, 500, 'server_error', 'Er is een fout opgetreden bij het ophalen van de gegevens.')
  }
}

export default handle
