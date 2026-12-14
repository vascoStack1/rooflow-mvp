// The only place that talks to Supabase. Components call the async functions below.
//
// Reads: from the server; without a connection from the last cache. Writes: applied to the cache straight away
// and put in a queue that is sent to the server (and kept in localStorage, so it survives a reload while offline).
import { supabase } from './supabase'
import type { Appointment } from '../agendaService'
import type { Defect, ListsData, Project, RoofSection } from '../App'

export const PHOTO_BUCKET = 'defect-photos'
export type Table = 'projects' | 'defects' | 'appointments' | 'lists'

// ---------------------------------------------------------------------------------------------
// Ids
// ---------------------------------------------------------------------------------------------

export function uuid(): string {
  const c = (globalThis as { crypto?: Crypto }).crypto
  if (c?.randomUUID) return c.randomUUID()
  const bytes = new Uint8Array(16)
  if (c?.getRandomValues) c.getRandomValues(bytes)
  else for (let i = 0; i < 16; i++) bytes[i] = Math.floor(Math.random() * 256)
  bytes[6] = (bytes[6] & 0x0f) | 0x40
  bytes[8] = (bytes[8] & 0x3f) | 0x80
  const hex = [...bytes].map((b) => b.toString(16).padStart(2, '0'))
  return `${hex.slice(0, 4).join('')}-${hex.slice(4, 6).join('')}-${hex.slice(6, 8).join('')}-${hex.slice(8, 10).join('')}-${hex.slice(10).join('')}`
}
export const isUuid = (value: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)

// ---------------------------------------------------------------------------------------------
// Status (online / pending changes) so the UI can show "Offline"
// ---------------------------------------------------------------------------------------------

export type SyncStatus = { online: boolean; pending: number; error: string }
let status: SyncStatus = { online: typeof navigator === 'undefined' ? true : navigator.onLine, pending: 0, error: '' }
const statusListeners = new Set<(status: SyncStatus) => void>()
function setStatus(patch: Partial<SyncStatus>) {
  const next = { ...status, ...patch }
  if (next.online === status.online && next.pending === status.pending && next.error === status.error) return
  status = next
  statusListeners.forEach((listener) => listener(status))
}
export const getStatus = () => status
export function subscribeStatus(listener: (status: SyncStatus) => void): () => void {
  statusListeners.add(listener)
  return () => { statusListeners.delete(listener) }
}
export const pendingCount = () => queue.length

function isNetworkError(error: unknown): boolean {
  if (typeof navigator !== 'undefined' && !navigator.onLine) return true
  const e = error as { message?: string; status?: number; name?: string } | null
  const message = String(e?.message ?? error ?? '')
  if (/failed to fetch|networkerror|network request failed|load failed|fetch failed|timeout|offline/i.test(message)) return true
  return typeof e?.status === 'number' && (e.status === 0 || e.status === 408 || e.status === 429 || e.status >= 500)
}

// ---------------------------------------------------------------------------------------------
// Cache and queue (localStorage)
// ---------------------------------------------------------------------------------------------

type Cache = { projects: Project[]; defects: Defect[]; appointments: Appointment[]; lists: ListsData | null; loaded: Partial<Record<Table, boolean>> }
const CACHE_KEY = 'rooflow.cache.v1'
const QUEUE_KEY = 'rooflow.queue.v1'

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key)
    return raw ? (JSON.parse(raw) as T) : fallback
  } catch {
    return fallback
  }
}
function writeJson(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    // Storage full: the app keeps working from memory
  }
}

const cache: Cache = readJson<Cache>(CACHE_KEY, { projects: [], defects: [], appointments: [], lists: null, loaded: {} })
cache.loaded ??= {}
const saveCache = () => writeJson(CACHE_KEY, cache)

type Op =
  | { kind: 'upsert'; table: string; rows: Record<string, unknown>[] }
  | { kind: 'delete'; table: string; id: string }
  | { kind: 'photo'; path: string; dataUrl: string }
const queue: Op[] = readJson<Op[]>(QUEUE_KEY, [])
setStatus({ pending: queue.length })

function enqueue(op: Op) {
  // Typing in a form saves on every keystroke: a change that is still waiting is replaced by the newer version of the same rows
  if (op.kind === 'upsert') {
    const key = (item: Op) => (item.kind === 'upsert' ? `${item.table}:${item.rows.map((row) => String(row.id)).join(',')}` : '')
    const index = queue.findIndex((item, position) => position >= (flushing ? 1 : 0) && key(item) === key(op))
    if (index >= 0) queue[index] = op
    else queue.push(op)
  } else queue.push(op)
  writeJson(QUEUE_KEY, queue)
  setStatus({ pending: queue.length })
  void flush()
}

/** Forget everything that is stored for the signed-in user (cache only; the queue is kept so no changes are lost). */
export function clearCache() {
  if (queue.length) return
  cache.projects = []
  cache.defects = []
  cache.appointments = []
  cache.lists = null
  cache.loaded = {}
  try { localStorage.removeItem(CACHE_KEY) } catch { /* ignore */ }
}

// ---------------------------------------------------------------------------------------------
// Rows <-> app types
// ---------------------------------------------------------------------------------------------

type Row = Record<string, any> // eslint-disable-line @typescript-eslint/no-explicit-any

const projectRow = (p: Project): Row => ({
  id: p.id, name: p.name, client: p.client, address: p.address, city: p.city, contact: p.contact, phone: p.phone,
  roof_type: p.roofType, area: p.area, notes: p.notes, completed: Boolean(p.completed), inspector_name: p.inspectorName ?? '', inspector_email: p.inspectorEmail ?? '', created_at: p.createdAt,
})
const sectionRow = (projectId: string, section: RoofSection, position: number): Row => ({ id: section.id, project_id: projectId, name: section.name, position })

function rowToProject(row: Row): Project {
  const sections = ([...(row.roof_sections ?? [])] as Row[]).sort((a, b) => (a.position ?? 0) - (b.position ?? 0))
  return {
    id: row.id, name: row.name, client: row.client ?? '', address: row.address ?? '', city: row.city ?? '', contact: row.contact ?? '', phone: row.phone ?? '',
    roofType: row.roof_type ?? '', area: row.area == null ? null : Number(row.area), notes: row.notes ?? '', completed: Boolean(row.completed), inspectorName: row.inspector_name ?? '', inspectorEmail: row.inspector_email ?? '', createdAt: row.created_at,
    roofSections: sections.map((section) => ({ id: section.id, name: section.name })),
  }
}

function defectRow(d: Defect, sectionId: string | null, photoPath: string | null): Row {
  return {
    id: d.id, project_id: d.projectId, roof_section_id: sectionId, roof_section_name: d.roofSection, project_name: d.projectName, location: d.location,
    category: d.category, component: d.component, defect: d.defect, action: d.action, size: d.size, width: d.width ?? null, unit: d.unit,
    material: d.material, brand: d.brand, tags: d.tags ?? [], count: d.count, note: d.note, status: d.status, photo_path: photoPath, source: d.source, suggested_type: d.suggestedType ?? '', created_at: d.createdAt,
  }
}
const rowToDefect = (row: Row): Defect => ({
  id: row.id, projectId: row.project_id, projectName: row.project_name ?? '', location: row.location ?? { projectName: '', client: '', address: '', city: '' },
  roofSection: row.roof_section_name ?? '', category: row.category ?? '', component: row.component ?? '', defect: row.defect ?? '', action: row.action ?? '',
  size: Number(row.size ?? 0), width: row.width == null ? undefined : Number(row.width), unit: row.unit ?? '', material: row.material ?? '', brand: row.brand ?? '',
  tags: row.tags ?? [], count: row.count ?? 1, note: row.note ?? '', status: row.status, photoPath: row.photo_path ?? undefined, source: row.source, suggestedType: row.suggested_type || undefined, createdAt: row.created_at,
})

const appointmentRow = (a: Appointment): Row => ({ id: a.id, project_id: a.projectId, date: a.date, time: a.time })
const rowToAppointment = (row: Row): Appointment => ({ id: row.id, projectId: row.project_id, date: row.date, time: String(row.time).slice(0, 5) })

// ---------------------------------------------------------------------------------------------
// Sending the queue
// ---------------------------------------------------------------------------------------------

async function dataUrlToBlob(dataUrl: string): Promise<Blob> {
  const [head, body] = dataUrl.split(',')
  const mime = /data:([^;]+)/.exec(head)?.[1] ?? 'image/jpeg'
  const bytes = Uint8Array.from(atob(body), (char) => char.charCodeAt(0))
  return new Blob([bytes], { type: mime })
}

async function run(op: Op) {
  if (!supabase) throw new Error('Supabase is niet geconfigureerd')
  if (op.kind === 'photo') {
    const blob = await dataUrlToBlob(op.dataUrl)
    const { error } = await supabase.storage.from(PHOTO_BUCKET).upload(op.path, blob, { contentType: blob.type || 'image/jpeg', upsert: true })
    if (error) throw error
  } else if (op.kind === 'upsert') {
    const { error } = await supabase.from(op.table).upsert(op.rows, { onConflict: 'id' })
    if (error) throw error
  } else {
    const { error } = await supabase.from(op.table).delete().eq('id', op.id)
    if (error) throw error
  }
}

let flushing: Promise<void> | null = null

/** Sends the queued changes in order. Stops at the first connection problem and tries again later. */
export function flush(): Promise<void> {
  if (flushing) return flushing
  if (!supabase || queue.length === 0) return Promise.resolve()
  flushing = (async () => {
    while (queue.length) {
      try {
        await run(queue[0])
        setStatus({ online: true })
      } catch (error) {
        if (isNetworkError(error)) {
          setStatus({ online: false })
          return
        }
        // The server refused this change (not a connection problem): drop it, otherwise it blocks the queue forever
        setStatus({ error: `Een wijziging kon niet worden opgeslagen: ${(error as { message?: string })?.message ?? 'onbekende fout'}` })
      }
      queue.shift()
      writeJson(QUEUE_KEY, queue)
      setStatus({ pending: queue.length })
    }
  })().finally(() => {
    flushing = null
    setStatus({ pending: queue.length })
  })
  return flushing
}

if (typeof window !== 'undefined') {
  window.addEventListener('online', () => { setStatus({ online: true }); void flush() })
  window.addEventListener('offline', () => setStatus({ online: false }))
  window.setInterval(() => { if (queue.length) void flush() }, 15000)
}

export const clearError = () => setStatus({ error: '' })
/** Shows a message in the error bar (also for errors that do not come from the queue, such as a photo that cannot be read) */
export const reportError = (message: string) => setStatus({ error: message })

// ---------------------------------------------------------------------------------------------
// Reading
// ---------------------------------------------------------------------------------------------

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = window.setTimeout(() => reject(new Error('timeout')), ms)
    promise.then((value) => { window.clearTimeout(timer); resolve(value) }, (error) => { window.clearTimeout(timer); reject(error) })
  })
}

/** Server first; offline: the cache. Throws when there is neither. */
async function read<T>(table: Table, fetchRows: () => PromiseLike<{ data: T | null; error: unknown }>, store: (data: T) => void, fromCache: () => unknown) {
  await flush()
  if (supabase && queue.length === 0) {
    try {
      // supabase-js retries failed reads for several seconds: with a cache to fall back on we do not wait that long
      const { data, error } = await withTimeout(Promise.resolve(fetchRows()), cache.loaded[table] ? 3500 : 7000)
      if (error) throw error
      store(data as T)
      cache.loaded[table] = true
      saveCache()
      setStatus({ online: true })
      return fromCache()
    } catch (error) {
      if (!isNetworkError(error)) throw error
      setStatus({ online: false })
    }
  }
  // Offline, or changes are still waiting to be sent (the cache has them, the server does not yet)
  if (!cache.loaded[table] && queue.length === 0) throw new Error('Geen verbinding met de server en nog geen opgeslagen gegevens.')
  return fromCache()
}

export async function listProjects(): Promise<Project[]> {
  return (await read(
    'projects',
    () => supabase!.from('projects').select('*, roof_sections(*)').order('created_at', { ascending: false }),
    (data: Row[]) => { cache.projects = data.map(rowToProject) },
    () => cache.projects,
  )) as Project[]
}
export async function getProject(id: string): Promise<Project | undefined> {
  return (await listProjects()).find((project) => project.id === id)
}

export async function listDefects(): Promise<Defect[]> {
  return (await read(
    'defects',
    () => supabase!.from('defects').select('*').order('created_at', { ascending: false }),
    (data: Row[]) => { cache.defects = data.map(rowToDefect) },
    () => cache.defects,
  )) as Defect[]
}
export async function getDefect(id: string): Promise<Defect | undefined> {
  return (await listDefects()).find((defect) => defect.id === id)
}

export async function listAppointments(range?: { from: string; to: string }): Promise<Appointment[]> {
  const all = (await read(
    'appointments',
    () => supabase!.from('appointments').select('*').order('date').order('time'),
    (data: Row[]) => { cache.appointments = data.map(rowToAppointment) },
    () => cache.appointments,
  )) as Appointment[]
  return all.filter((a) => !range || (a.date >= range.from && a.date <= range.to)).sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time))
}
export async function getAppointment(id: string): Promise<Appointment | undefined> {
  return (await listAppointments()).find((a) => a.id === id)
}

/** The managed lists; null = no row on the server yet, so the defaults apply. */
export async function getLists(): Promise<ListsData | null> {
  return (await read(
    'lists',
    () => supabase!.from('lists').select('*').limit(1),
    (data: Row[]) => { cache.lists = data[0]?.data ?? null },
    () => cache.lists,
  )) as ListsData | null
}

// ---------------------------------------------------------------------------------------------
// Writing (optimistic: cache first, then the queue)
// ---------------------------------------------------------------------------------------------

const upsertById = <T extends { id: string }>(list: T[], item: T, atStart = true) => {
  const index = list.findIndex((entry) => entry.id === item.id)
  if (index >= 0) list[index] = item
  else if (atStart) list.unshift(item)
  else list.push(item)
}

export async function saveProject(project: Project): Promise<void> {
  const previous = cache.projects.find((item) => item.id === project.id)
  upsertById(cache.projects, project)
  enqueue({ kind: 'upsert', table: 'projects', rows: [projectRow(project)] })
  if (project.roofSections.length) enqueue({ kind: 'upsert', table: 'roof_sections', rows: project.roofSections.map((section, index) => sectionRow(project.id, section, index)) })
  for (const gone of (previous?.roofSections ?? []).filter((old) => !project.roofSections.some((section) => section.id === old.id))) {
    enqueue({ kind: 'delete', table: 'roof_sections', id: gone.id })
  }
  saveCache()
}

export async function deleteProject(id: string): Promise<void> {
  cache.projects = cache.projects.filter((project) => project.id !== id)
  cache.defects = cache.defects.filter((defect) => defect.projectId !== id)
  cache.appointments = cache.appointments.filter((appointment) => appointment.projectId !== id)
  enqueue({ kind: 'delete', table: 'projects', id })
  saveCache()
}

export async function saveDefect(defect: Defect): Promise<void> {
  // A photo that was queued before keeps its path: editing the defect again must not upload it again
  let photoPath = defect.photoPath ?? cache.defects.find((item) => item.id === defect.id)?.photoPath ?? null
  if (defect.photo && !photoPath) {
    // Photos go to the bucket, the row only keeps the path
    photoPath = `${defect.projectId ?? 'loose'}/${defect.id}.jpg`
    enqueue({ kind: 'photo', path: photoPath, dataUrl: defect.photo })
  }
  const section = cache.projects.find((project) => project.id === defect.projectId)?.roofSections.find((item) => item.name === defect.roofSection)
  upsertById(cache.defects, { ...defect, photoPath: photoPath ?? undefined })
  enqueue({ kind: 'upsert', table: 'defects', rows: [defectRow(defect, section?.id ?? null, photoPath)] })
  saveCache()
}

export async function deleteDefect(id: string): Promise<void> {
  cache.defects = cache.defects.filter((defect) => defect.id !== id)
  enqueue({ kind: 'delete', table: 'defects', id })
  saveCache()
}

export async function saveAppointment(appointment: Appointment): Promise<Appointment> {
  upsertById(cache.appointments, appointment)
  enqueue({ kind: 'upsert', table: 'appointments', rows: [appointmentRow(appointment)] })
  saveCache()
  return appointment
}

export async function deleteAppointment(id: string): Promise<void> {
  cache.appointments = cache.appointments.filter((appointment) => appointment.id !== id)
  enqueue({ kind: 'delete', table: 'appointments', id })
  saveCache()
}

export async function saveLists(lists: ListsData): Promise<void> {
  cache.lists = lists
  cache.loaded.lists = true
  // One row: the unique "singleton" column makes the upsert replace it
  if (!supabase) return
  enqueue({ kind: 'upsert', table: 'lists', rows: [{ singleton: true, data: lists, id: listsRowId() }] })
  saveCache()
}
export async function deleteLists(): Promise<void> {
  cache.lists = null
  enqueue({ kind: 'delete', table: 'lists', id: listsRowId() })
  saveCache()
}
// The lists row has a fixed id, so every client upserts the same row
const listsRowId = () => '00000000-0000-4000-8000-000000000001'

// Diffs for state held by the UI: send what changed between two versions of a list
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)

export function pushProjects(previous: Project[], next: Project[]) {
  const before = new Map(previous.map((item) => [item.id, item]))
  for (const item of next) if (!same(before.get(item.id), item)) void saveProject(item)
  const ids = new Set(next.map((item) => item.id))
  for (const item of previous) if (!ids.has(item.id)) void deleteProject(item.id)
}
export function pushDefects(previous: Defect[], next: Defect[]) {
  const before = new Map(previous.map((item) => [item.id, item]))
  for (const item of next) if (!same(before.get(item.id), item)) void saveDefect(item)
  const ids = new Set(next.map((item) => item.id))
  for (const item of previous) if (!ids.has(item.id)) void deleteDefect(item.id)
}

// ---------------------------------------------------------------------------------------------
// Photos
// ---------------------------------------------------------------------------------------------

const signed = new Map<string, { url: string; expires: number }>()
export async function signedPhotoUrl(path: string): Promise<string | null> {
  const hit = signed.get(path)
  if (hit && hit.expires > Date.now()) return hit.url
  if (!supabase) return null
  try {
    const { data, error } = await supabase.storage.from(PHOTO_BUCKET).createSignedUrl(path, 3600)
    if (error || !data) throw error ?? new Error('geen url')
    signed.set(path, { url: data.signedUrl, expires: Date.now() + 50 * 60 * 1000 })
    return data.signedUrl
  } catch (error) {
    if (isNetworkError(error)) setStatus({ online: false })
    return null
  }
}

// ---------------------------------------------------------------------------------------------
// Realtime
// ---------------------------------------------------------------------------------------------

export function subscribeChanges(onChange: (table: Table) => void): () => void {
  if (!supabase) return () => {}
  const client = supabase
  const channel = client.channel('rooflow-changes')
  for (const table of ['projects', 'defects', 'appointments', 'lists'] as Table[]) {
    channel.on('postgres_changes', { event: '*', schema: 'public', table }, () => onChange(table))
  }
  channel.subscribe()
  return () => { void client.removeChannel(channel) }
}

// ---------------------------------------------------------------------------------------------
// One-time upload of the old localStorage data
// ---------------------------------------------------------------------------------------------

export const LEGACY_KEYS = ['rooflow.projects.v1', 'rooflow.defects.v1', 'rooflow.agenda.v1', 'rooflow.completed.v1', 'rooflow.lists.v1', 'rooflow.customdefects.v1']

export type LegacyBundle = { projects: Project[]; defects: Defect[]; appointments: Appointment[]; completed: string[]; lists: ListsData | null }

export function clearLegacy() {
  for (const key of LEGACY_KEYS) {
    try { localStorage.removeItem(key) } catch { /* ignore */ }
  }
}

/** Uploads old local data in one go. Old ids are not uuids, so everything gets new ids. Throws on the first failure. */
export async function uploadLegacy(bundle: LegacyBundle): Promise<{ projects: number; defects: number; appointments: number }> {
  if (!supabase) throw new Error('Supabase is niet geconfigureerd')
  await flush()
  const check = (error: unknown) => { if (error) throw error }
  const projectIds = new Map<string, string>()
  const sectionIds = new Map<string, string>()
  const mapId = (map: Map<string, string>, id: string) => {
    const existing = map.get(id)
    if (existing) return existing
    const next = isUuid(id) ? id : uuid()
    map.set(id, next)
    return next
  }
  const completed = new Set(bundle.completed)

  const projects = bundle.projects.map((project) => ({ ...project, id: mapId(projectIds, project.id), completed: project.completed || completed.has(project.id), roofSections: project.roofSections.map((section) => ({ ...section, id: mapId(sectionIds, section.id) })) }))
  if (projects.length) {
    check((await supabase.from('projects').upsert(projects.map(projectRow), { onConflict: 'id' })).error)
    const sections = projects.flatMap((project) => project.roofSections.map((section, index) => sectionRow(project.id, section, index)))
    if (sections.length) check((await supabase.from('roof_sections').upsert(sections, { onConflict: 'id' })).error)
  }

  const appointments = bundle.appointments.flatMap((appointment) => {
    const projectId = projectIds.get(appointment.projectId)
    return projectId ? [{ ...appointment, id: mapId(new Map(), appointment.id), projectId }] : []
  })
  if (appointments.length) check((await supabase.from('appointments').upsert(appointments.map(appointmentRow), { onConflict: 'id' })).error)

  let defectCount = 0
  for (const defect of bundle.defects) {
    const projectId = defect.projectId ? projectIds.get(defect.projectId) ?? null : null
    const id = isUuid(defect.id) ? defect.id : uuid()
    // A photo that was queued before keeps its path: editing the defect again must not upload it again
  let photoPath = defect.photoPath ?? cache.defects.find((item) => item.id === defect.id)?.photoPath ?? null
    if (defect.photo) {
      photoPath = `${projectId ?? 'loose'}/${id}.jpg`
      const blob = await dataUrlToBlob(defect.photo)
      const { error } = await supabase.storage.from(PHOTO_BUCKET).upload(photoPath, blob, { contentType: blob.type || 'image/jpeg', upsert: true })
      check(error)
    }
    const section = projects.find((project) => project.id === projectId)?.roofSections.find((item) => item.name === defect.roofSection)
    check((await supabase.from('defects').upsert([defectRow({ ...defect, id, projectId }, section?.id ?? null, photoPath)], { onConflict: 'id' })).error)
    defectCount++
  }

  if (bundle.lists) check((await supabase.from('lists').upsert([{ id: listsRowId(), singleton: true, data: bundle.lists }], { onConflict: 'id' })).error)

  // Start from the server's version
  cache.loaded = {}
  return { projects: projects.length, defects: defectCount, appointments: appointments.length }
}
