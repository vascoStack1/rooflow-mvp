// The only place that talks to Supabase. Components call the async functions below.
//
// Reads: from the server; without a connection from the last cache. Writes: applied to the cache straight away
// and put in a queue that is sent to the server (and kept in localStorage, so it survives a reload while offline).
import { supabase } from './supabase'
import type { Appointment } from '../agendaService'
import type { Defect, Project, RoofSection } from '../App'
import type { ListsData } from './speech'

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

/** One change that waits to be sent. `error` = why the server refused it the last time (it stays in the queue). */
export type QueueItem = { key: string; table: string; id: string; label: string; error: string; attempts: number }
export type SyncStatus = { online: boolean; pending: number; error: string; items: QueueItem[] }
let status: SyncStatus = { online: typeof navigator === 'undefined' ? true : navigator.onLine, pending: 0, error: '', items: [] }
const statusListeners = new Set<(status: SyncStatus) => void>()
function setStatus(patch: Partial<SyncStatus>) {
  const next = { ...status, ...patch }
  if (next.online === status.online && next.pending === status.pending && next.error === status.error && JSON.stringify(next.items) === JSON.stringify(status.items)) return
  status = next
  statusListeners.forEach((listener) => listener(status))
}
export const getStatus = () => status
export function subscribeStatus(listener: (status: SyncStatus) => void): () => void {
  statusListeners.add(listener)
  return () => { statusListeners.delete(listener) }
}
export const pendingCount = () => queue.length

// Error text: a message from reportError (photo problems and so on), else the refused changes in the queue
let manualError = ''
let dismissedQueueError = ''
function queueError(): string {
  const stuck = queue.filter((op) => op.error)
  if (!stuck.length) return ''
  const text = `${stuck.length === 1 ? 'Een wijziging is' : `${stuck.length} wijzigingen zijn`} niet opgeslagen op de server (blijft in de wachtrij): ${stuck[stuck.length - 1].error}`
  return text === dismissedQueueError ? '' : text
}

function describeOp(op: Op): { table: string; id: string; label: string } {
  if (op.kind === 'photo') return { table: 'photo', id: op.path, label: 'Foto' }
  if (op.kind === 'delete' || op.kind === 'softdelete') return { table: op.table, id: op.id, label: `Verwijderen (${op.table})` }
  const row = op.rows[0] ?? {}
  const id = String(row.id ?? '')
  const names: Record<string, string> = {
    projects: `Project: ${row.name ?? ''}`,
    roof_sections: `Dakvlakken van project ${op.rows.length > 1 ? `(${op.rows.length})` : String(row.name ?? '')}`,
    defects: `Gebrek: ${row.component || row.defect || ''}${row.project_name ? ` (${row.project_name})` : ''}`,
    appointments: `Afspraak ${row.date ?? ''} ${row.time ?? ''}`,
    lists: 'Beheerde lijsten',
  }
  return { table: op.table, id, label: names[op.table] ?? op.table }
}

function refreshStatus() {
  const items: QueueItem[] = queue.map((op, index) => ({ key: String(index), ...describeOp(op), error: op.error ?? '', attempts: op.attempts ?? 0 }))
  setStatus({ pending: queue.length, items, error: manualError || queueError() })
}

/** True when this row is not (completely) on the server yet. Used for the label "Nog niet gesynchroniseerd". */
export function isUnsynced(table: Table, id: string): boolean {
  return queue.some((op) => {
    if (op.kind === 'photo') return false
    if (op.kind === 'delete' || op.kind === 'softdelete') return op.table === table && op.id === id
    if (op.table === table) return op.rows.some((row) => row.id === id)
    return table === 'projects' && op.table === 'roof_sections' && op.rows.some((row) => row.project_id === id)
  })
}
export const listsUnsynced = () => queue.some((op) => op.kind !== 'photo' && op.table === 'lists')

/** Only the office may change the lists (RLS); other roles never upload local list changes. */
let office = false
export const setOffice = (value: boolean) => { office = value }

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

type Cache = {
  projects: Project[]; defects: Defect[]; appointments: Appointment[]; lists: ListsData | null; loaded: Partial<Record<Table, boolean>>
  /** Ids that are known to be on the server: a local row that is not there and not in this list was never sent */
  synced?: Partial<Record<'projects' | 'defects' | 'appointments', string[]>>
  /** JSON of the lists as the server has them */
  listsSynced?: string
}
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
cache.synced ??= {}
const saveCache = () => writeJson(CACHE_KEY, cache)

type OpBody =
  | { kind: 'upsert'; table: string; rows: Record<string, unknown>[] }
  | { kind: 'delete'; table: string; id: string }
  /** Marks the row as deleted (deleted_at) instead of removing it, so Baudex can see that it is gone */
  | { kind: 'softdelete'; table: string; id: string; at: string }
  | { kind: 'photo'; path: string; dataUrl: string }
type Op = OpBody & { error?: string; attempts?: number; rescue?: boolean }
const queue: Op[] = readJson<Op[]>(QUEUE_KEY, [])
let current: Op | null = null
let syncedCount = 0
/** Number of items that were found on this device only, sent to the server and confirmed since the last call. */
export function takeSynced(): number {
  const count = syncedCount
  syncedCount = 0
  return count
}

function enqueue(body: OpBody, rescue = false) {
  const op: Op = rescue ? { ...body, rescue: true } : body
  // Typing in a form saves on every keystroke: a change that is still waiting is replaced by the newer version of the same rows
  if (op.kind === 'upsert') {
    const key = (item: Op) => (item.kind === 'upsert' ? `${item.table}:${item.rows.map((row) => String(row.id)).join(',')}` : '')
    const index = queue.findIndex((item) => item !== current && key(item) === key(op))
    if (index >= 0) queue[index] = { ...op, rescue: op.rescue || queue[index].rescue }
    else queue.push(op)
  } else queue.push(op)
  writeJson(QUEUE_KEY, queue)
  refreshStatus()
  void flush()
}

/** Forget everything that is stored for the signed-in user (cache only; the queue is kept so no changes are lost). */
export function clearCache() {
  // What is on the server can go; what only exists here (never sent, or waiting in the queue) is never thrown away
  const keepRows = <T extends { id: string }>(table: SyncTable, rows: T[]) => {
    const synced = new Set(cache.synced?.[table] ?? [])
    const waiting = pendingUpserts(table)
    return rows.filter((row) => waiting.has(row.id) || !synced.has(row.id))
  }
  cache.projects = keepRows('projects', cache.projects)
  cache.defects = keepRows('defects', cache.defects)
  cache.appointments = keepRows('appointments', cache.appointments)
  if (cache.lists && JSON.stringify(cache.lists) === (cache.listsSynced ?? '__never__') && !listsUnsynced()) cache.lists = null
  cache.synced = {}
  cache.loaded = {}
  const empty = !cache.projects.length && !cache.defects.length && !cache.appointments.length && !cache.lists && !queue.length
  if (empty) { try { localStorage.removeItem(CACHE_KEY) } catch { /* ignore */ } } else saveCache()
}

// ---------------------------------------------------------------------------------------------
// Rows <-> app types
// ---------------------------------------------------------------------------------------------

type Row = Record<string, any> // eslint-disable-line @typescript-eslint/no-explicit-any

const projectRow = (p: Project): Row => ({
  id: p.id, name: p.name, client: p.client, address: p.address, city: p.city, contact: p.contact, phone: p.phone,
  roof_type: p.roofType, area: p.area, rgs_referentie: p.rgsReference ?? '', notes: p.notes, completed: Boolean(p.completed), inspector_name: p.inspectorName ?? '', inspector_email: p.inspectorEmail ?? '', created_at: p.createdAt,
})
const sectionRow = (projectId: string, section: RoofSection, position: number): Row => ({ id: section.id, project_id: projectId, name: section.name, position })

function rowToProject(row: Row): Project {
  const sections = ([...(row.roof_sections ?? [])] as Row[]).filter((section) => !section.deleted_at).sort((a, b) => (a.position ?? 0) - (b.position ?? 0))
  return {
    id: row.id, name: row.name, client: row.client ?? '', address: row.address ?? '', city: row.city ?? '', contact: row.contact ?? '', phone: row.phone ?? '',
    roofType: row.roof_type ?? '', area: row.area == null ? null : Number(row.area), rgsReference: row.rgs_referentie ?? '', notes: row.notes ?? '', completed: Boolean(row.completed), inspectorName: row.inspector_name ?? '', inspectorEmail: row.inspector_email ?? '', createdAt: row.created_at,
    roofSections: sections.map((section) => ({ id: section.id, name: section.name })),
  }
}

function defectRow(d: Defect, sectionId: string | null, photoPath: string | null): Row {
  return {
    id: d.id, project_id: d.projectId, roof_section_id: sectionId, roof_section_name: d.roofSection, project_name: d.projectName, location: d.location,
    category: d.category, category_code: d.categoryCode ?? '', component_code: d.componentCode ?? '', defect_code: d.defectCode ?? '', component: d.component, defect: d.defect, action: d.action, size: d.size, width: d.width ?? null, unit: d.unit,
    material: d.material, brand: d.brand, tags: d.tags ?? [], count: d.count ?? null, note: d.note, status: d.status, photo_path: photoPath, source: d.source, suggested_type: d.suggestedType ?? '', created_at: d.createdAt,
  }
}
const rowToDefect = (row: Row): Defect => ({
  id: row.id, projectId: row.project_id, projectName: row.project_name ?? '', location: row.location ?? { projectName: '', client: '', address: '', city: '' },
  roofSection: row.roof_section_name ?? '', category: row.category ?? '', component: row.component ?? '', defect: row.defect ?? '', action: row.action ?? '',
  size: Number(row.size ?? 0), width: row.width == null ? undefined : Number(row.width), unit: row.unit ?? '', material: row.material ?? '', brand: row.brand ?? '',
  createdBy: row.created_by ?? undefined, tags: row.tags ?? [], count: row.count ?? null, categoryCode: row.category_code ?? '', componentCode: row.component_code ?? '', defectCode: row.defect_code ?? '', note: row.note ?? '', status: row.status, photoPath: row.photo_path ?? undefined, source: row.source, suggestedType: row.suggested_type || undefined, createdAt: row.created_at,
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
  } else if (op.kind === 'softdelete') {
    const { error } = await supabase.from(op.table).update({ deleted_at: op.at }).eq('id', op.id)
    if (error) throw error
  } else {
    const { error } = await supabase.from(op.table).delete().eq('id', op.id)
    if (error) throw error
  }
}

let flushing: Promise<void> | null = null

function describeError(error: unknown): string {
  const e = error as { message?: string; details?: string; hint?: string; code?: string } | null
  const base = [e?.message ?? (typeof error === 'string' ? error : 'onbekende fout'), e?.details, e?.hint].filter(Boolean).join(' – ')
  let advice = ''
  if (/column|schema cache|PGRST204|42703/i.test(`${base} ${e?.code ?? ''}`)) advice = ' → Er ontbreekt een kolom in de database: voer supabase/schema.sql en supabase/api.sql uit in de Supabase SQL Editor.'
  else if (/row-level security|42501|permission denied/i.test(`${base} ${e?.code ?? ''}`)) advice = ' → Geen rechten (RLS): controleer de rol van de gebruiker en voer supabase/roles.sql uit.'
  return `${base}${e?.code ? ` [${e.code}]` : ''}${advice}`
}

function markSynced(op: Op) {
  if (op.kind === 'upsert') {
    if (op.table === 'projects' || op.table === 'defects' || op.table === 'appointments') {
      const list = (cache.synced![op.table] ??= [])
      for (const row of op.rows) if (!list.includes(String(row.id))) list.push(String(row.id))
    } else if (op.table === 'lists') cache.listsSynced = JSON.stringify(op.rows[0]?.data ?? null)
  } else if (op.kind === 'delete' && op.table === 'lists') cache.listsSynced = ''
  saveCache()
}

/**
 * Sends the queued changes. A change the server refuses (RLS, missing column, constraint) is NOT dropped: it stays in the
 * queue with the real error and is tried again later (other changes go on, and a refused one can succeed after the rows
 * it depends on were sent). A connection problem stops the run.
 */
export function flush(): Promise<void> {
  if (flushing) return flushing
  if (!supabase || queue.length === 0) return Promise.resolve()
  flushing = (async () => {
    let progress = true
    while (progress && queue.length) {
      progress = false
      for (let i = 0; i < queue.length; ) {
        const op = queue[i]
        current = op
        try {
          await run(op)
        } catch (error) {
          current = null
          if (isNetworkError(error)) {
            setStatus({ online: false })
            return
          }
          op.error = describeError(error)
          op.attempts = (op.attempts ?? 0) + 1
          console.error('rooflow sync', op.kind, (op as { table?: string }).table, error)
          writeJson(QUEUE_KEY, queue)
          refreshStatus()
          i++
          continue
        }
        current = null
        const index = queue.indexOf(op)
        if (index >= 0) queue.splice(index, 1)
        if (op.rescue) syncedCount++
        markSynced(op)
        writeJson(QUEUE_KEY, queue)
        setStatus({ online: true })
        refreshStatus()
        progress = true
      }
    }
  })().finally(() => {
    flushing = null
    current = null
    refreshStatus()
  })
  return flushing
}

/** "Nu synchroniseren": tries every waiting change once more and says how many are left. */
export async function syncNow(): Promise<number> {
  dismissedQueueError = ''
  for (const op of queue) { op.error = ''; }
  refreshStatus()
  if (typeof navigator !== 'undefined' && navigator.onLine) setStatus({ online: true })
  await flush()
  return queue.length
}

if (typeof window !== 'undefined') {
  window.addEventListener('online', () => { setStatus({ online: true }); void flush() })
  window.addEventListener('offline', () => setStatus({ online: false }))
  window.setInterval(() => { if (queue.length) void flush() }, 15000)
}
refreshStatus()

export const clearError = () => { manualError = ''; dismissedQueueError = queueError() || dismissedQueueError; refreshStatus() }
/** Shows a message in the error bar (also for errors that do not come from the queue, such as a photo that cannot be read) */
export const reportError = (message: string) => { manualError = message; refreshStatus() }

// ---------------------------------------------------------------------------------------------
// Reading
// ---------------------------------------------------------------------------------------------

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = window.setTimeout(() => reject(new Error('timeout')), ms)
    promise.then((value) => { window.clearTimeout(timer); resolve(value) }, (error) => { window.clearTimeout(timer); reject(error) })
  })
}

type SyncTable = 'projects' | 'defects' | 'appointments'

const pendingUpserts = (table: SyncTable) => new Set(queue.flatMap((op) => {
  if (op.kind !== 'upsert') return []
  if (op.table === table) return op.rows.map((row) => String(row.id))
  return table === 'projects' && op.table === 'roof_sections' ? op.rows.map((row) => String(row.project_id)) : []
}))
const pendingDeletes = (table: SyncTable) => new Set(queue.flatMap((op) => ((op.kind === 'delete' || op.kind === 'softdelete') && op.table === table ? [op.id] : [])))

/** A local row that the server does not have: sent again (never lost). Photos of defects go along. */
function rescueRow(table: SyncTable, item: Project | Defect | Appointment) {
  if (table === 'projects') {
    const project = item as Project
    enqueue({ kind: 'upsert', table: 'projects', rows: [projectRow(project)] }, true)
    if (project.roofSections.length) enqueue({ kind: 'upsert', table: 'roof_sections', rows: project.roofSections.map((section, index) => sectionRow(project.id, section, index)) }, true)
  } else if (table === 'defects') {
    const defect = item as Defect
    let photoPath = defect.photoPath ?? null
    if (defect.photo) {
      photoPath ??= `${defect.projectId ?? 'loose'}/${defect.id}.jpg`
      enqueue({ kind: 'photo', path: photoPath, dataUrl: defect.photo })
    }
    const section = cache.projects.find((project) => project.id === defect.projectId)?.roofSections.find((entry) => entry.name === defect.roofSection)
    enqueue({ kind: 'upsert', table: 'defects', rows: [defectRow(defect, section?.id ?? null, photoPath)] }, true)
  } else enqueue({ kind: 'upsert', table: 'appointments', rows: [appointmentRow(item as Appointment)] }, true)
}

/**
 * Merges the server's rows with what only exists on this device: rows that were never sent, and rows with a change that
 * is still waiting. Those win over the server version and (when they were never sent) are queued again.
 */
function mergeLocal<T extends { id: string }>(table: SyncTable, serverIds: Set<string>): { keep: T[]; rescue: T[] } {
  const synced = new Set(cache.synced?.[table] ?? [])
  const waiting = pendingUpserts(table)
  const deleting = pendingDeletes(table)
  const keep: T[] = []
  const rescue: T[] = []
  for (const item of cache[table] as unknown as T[]) {
    if (deleting.has(item.id)) continue
    if (serverIds.has(item.id)) { if (waiting.has(item.id)) keep.push(item); continue }
    if (waiting.has(item.id)) keep.push(item)
    else if (!synced.has(item.id)) { keep.push(item); rescue.push(item) } // never reached the server
    // else: it was on the server and is gone now (deleted by someone else)
  }
  return { keep, rescue }
}

/** Server first; offline: the cache. Throws when there is neither. */
async function read<T>(table: Table, fetchRows: () => PromiseLike<{ data: T | null; error: unknown }>, store: (data: T) => void, fromCache: () => unknown) {
  await flush()
  if (supabase) {
    try {
      // supabase-js retries failed reads for several seconds: with a cache to fall back on we do not wait that long
      const { data, error } = await withTimeout(Promise.resolve(fetchRows()), cache.loaded[table] ? 3500 : 7000)
      if (error) throw error
      let rescue: (() => void) | null = null
      if (table === 'lists') {
        const rows = data as unknown as Row[]
        rescue = reconcileLists(rows[0]?.data ?? null)
      } else {
        const rows = data as unknown as Row[]
        const serverIds = new Set(rows.map((row) => String(row.id)))
        const { keep, rescue: lost } = mergeLocal<{ id: string }>(table, serverIds)
        store(data as T)
        const list = cache[table] as unknown as { id: string }[]
        for (const item of keep) upsertById(list, item, false)
        cache.synced![table] = [...serverIds]
        for (const item of lost) cache.synced![table] = (cache.synced![table] ?? []).filter((id) => id !== item.id)
        if (lost.length) rescue = () => { for (const item of lost) rescueRow(table, item as never) }
      }
      cache.loaded[table] = true
      saveCache()
      setStatus({ online: true })
      rescue?.()
      return fromCache()
    } catch (error) {
      if (!isNetworkError(error)) throw error
      setStatus({ online: false })
    }
  }
  if (!cache.loaded[table] && queue.length === 0) throw new Error('Geen verbinding met de server en nog geen opgeslagen gegevens.')
  return fromCache()
}

export async function listProjects(): Promise<Project[]> {
  return (await read(
    'projects',
    () => supabase!.from('projects').select('*, roof_sections(*)').is('deleted_at', null).order('created_at', { ascending: false }),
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
    () => supabase!.from('defects').select('*').is('deleted_at', null).order('created_at', { ascending: false }),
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
    () => undefined,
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
    enqueue({ kind: 'softdelete', table: 'roof_sections', id: gone.id, at: new Date().toISOString() })
  }
  saveCache()
}

export async function deleteProject(id: string): Promise<void> {
  const previous = cache.projects.find((project) => project.id === id)
  const removedDefects = cache.defects.filter((defect) => defect.projectId === id)
  cache.projects = cache.projects.filter((project) => project.id !== id)
  cache.defects = cache.defects.filter((defect) => defect.projectId !== id)
  const removedAppointments = cache.appointments.filter((appointment) => appointment.projectId === id)
  cache.appointments = cache.appointments.filter((appointment) => appointment.projectId !== id)
  // Appointments are not reported to Baudex: they are really removed (the project is only soft-deleted, so no cascade)
  for (const appointment of removedAppointments) enqueue({ kind: 'delete', table: 'appointments', id: appointment.id })
  // Soft delete: the project, its roof sections and its defects get deleted_at (the app hides them, the API reports them)
  const at = new Date().toISOString()
  for (const section of previous?.roofSections ?? []) enqueue({ kind: 'softdelete', table: 'roof_sections', id: section.id, at })
  for (const defect of removedDefects) enqueue({ kind: 'softdelete', table: 'defects', id: defect.id, at })
  enqueue({ kind: 'softdelete', table: 'projects', id, at })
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
  enqueue({ kind: 'softdelete', table: 'defects', id, at: new Date().toISOString() })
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

// ---------------------------------------------------------------------------------------------
// Lists: the server row is the truth. Local changes that never reached it are merged in and sent (office only).
// ---------------------------------------------------------------------------------------------

const hasName = (names: string[], name: string) => names.some((item) => item.toLowerCase() === name.toLowerCase())
const unionText = (a: string[], b: string[]) => [...a, ...b.filter((item) => !hasName(a, item))]
function unionItems<T extends { name: string; aliases: string[] }>(a: T[], b: T[]): T[] {
  const merged = a.map((item) => {
    const other = b.find((entry) => entry.name.toLowerCase() === item.name.toLowerCase())
    return other ? { ...item, aliases: unionText(item.aliases, other.aliases) } : item
  })
  return [...merged, ...b.filter((item) => !a.some((entry) => entry.name.toLowerCase() === item.name.toLowerCase()))]
}
export function mergeLists(server: ListsData, local: ListsData): ListsData {
  const categories = server.categories.map((category) => {
    const other = local.categories.find((item) => item.name === category.name)
    if (!other) return category
    const onderdelen = category.onderdelen.map((component) => {
      const match = other.onderdelen.find((item) => item.label === component.label)
      return match ? { ...component, eigenschappen: unionText(component.eigenschappen, match.eigenschappen), gebreken: unionText(component.gebreken, match.gebreken) } : component
    })
    return { ...category, onderdelen: [...onderdelen, ...other.onderdelen.filter((item) => !category.onderdelen.some((component) => component.label === item.label))] }
  })
  return {
    actions: unionText(server.actions, local.actions),
    roofTypes: unionText(server.roofTypes ?? [], local.roofTypes ?? []),
    materials: unionItems(server.materials, local.materials),
    brands: unionItems(server.brands, local.brands),
    categories: [...categories, ...local.categories.filter((item) => !server.categories.some((category) => category.name === item.name))],
  }
}

/** Called with the server's lists (null = no row). Returns what to do after the cache is saved. */
function reconcileLists(server: ListsData | null): (() => void) | null {
  const waiting = queue.some((op) => op.kind !== 'photo' && op.table === 'lists')
  const local = cache.lists
  if (waiting) return null // a list change of ours is on its way: it wins
  const serverJson = server ? JSON.stringify(server) : ''
  const localChanged = Boolean(local) && JSON.stringify(local) !== (cache.listsSynced ?? '__never__')
  if (office && local && localChanged) {
    const merged = server ? mergeLists(server, local) : local
    cache.lists = merged
    if (JSON.stringify(merged) === serverJson) { cache.listsSynced = serverJson; return null }
    return () => enqueue({ kind: 'upsert', table: 'lists', rows: [{ singleton: true, data: merged, id: listsRowId() }] }, true)
  }
  cache.lists = server
  cache.listsSynced = serverJson
  return null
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
// Speech log: raw transcript + device + result, so the office can see what each phone makes of the speech
// ---------------------------------------------------------------------------------------------

let speechLogError = ''
let speechLogWorks = false
/** Why the last speech-log insert failed ('' = fine). Shown to the office on the sync screen. */
export const getSpeechLogError = () => speechLogError

export type SpeechLogEntry = {
  mode: 'defect' | 'project'
  raw: string
  alternatives: string[][]
  count: number
  result: unknown
  email: string
  /** Why the recording stopped: gebruiker, fout: ..., scherm verlaten */
  stopReason?: string
  seconds?: number
}

/**
 * Logs what a device made of the speech: raw transcript, device, mode, length, why the recording stopped and the result.
 * Everything except the core columns is kept inside the jsonb column "result", so the table needs no extra columns.
 * A failed insert never gets in the way of the inspector; the reason is kept (getSpeechLogError) for the office.
 */
export async function logSpeech(entry: SpeechLogEntry): Promise<void> {
  if (!supabase) return
  if (!entry.raw.trim() && !entry.stopReason) return
  const words = entry.raw.trim() ? entry.raw.trim().split(/\s+/).length : 0
  const row = {
    id: uuid(),
    mode: entry.mode,
    source: entry.alternatives.length ? 'microfoon' : 'getypt',
    raw_transcript: entry.raw,
    alternatives: entry.alternatives,
    result_count: entry.count,
    result: { aantal: entry.count, gebreken: entry.result, reden_gestopt: entry.stopReason ?? '', duur_seconden: entry.seconds != null ? Math.round(entry.seconds) : null, lengte_tekens: entry.raw.length, aantal_woorden: words },
    user_agent: typeof navigator === 'undefined' ? '' : navigator.userAgent,
    user_email: entry.email,
  }
  try {
    const { error } = await supabase.from('speech_logs').insert(row)
    if (error) throw error
    speechLogWorks = true
    speechLogError = ''
  } catch (error) {
    if (isNetworkError(error)) {
      // Offline: sent later with the other changes (only when the log worked before, so a missing table never blocks the queue)
      if (speechLogWorks) enqueue({ kind: 'upsert', table: 'speech_logs', rows: [row] })
      return
    }
    speechLogError = describeError(error)
    console.warn('speech_logs', speechLogError)
  }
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
