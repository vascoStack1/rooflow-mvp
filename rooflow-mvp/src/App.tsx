import { createContext, useContext, useEffect, useRef, useState, type ChangeEvent, type FormEvent, type ReactNode } from 'react'
import type { User } from '@supabase/supabase-js'
import { supabase, supabaseConfigured } from './lib/supabase'
import gebrekenData from './data/gebreken.json'
import * as db from './lib/db'
import { compactText, type ListItem } from './lib/recognize'
import { CONFIDENCE_THRESHOLD, mergeTranscript, termScore, canonicalSection, ROOF_TYPES, codesFor, withCodes, EMPTY_PROJECT_DRAFT, parseProjectDetailed, parseProjectSpeech, type ProjectDraft, parseSpeechMulti, NUM_WORDS, NUM_WORD_PATTERN, type Recognition, ACTIONS, CATEGORIES, EMPTY_DRAFT, LISTS, MATERIAL_ITEMS, BRAND_ITEMS, DEFAULT_CATEGORY, applyLists, afmetingOf, isCountable, categoryOf, componentOf, defaultLists, fmtNum, parseSpeech, unitForKind, type Afmeting, type CategoryData, type ComponentData, type Draft, type ListCategory, type ListsData, type ParsedSpeech } from './lib/speech'
import { addDays, deleteAppointment, getAppointments, isoWeekNumber, parseISODate, saveAppointment, startOfWeek, toISODate, type Appointment } from './agendaService'

type Screen =
  | 'home'
  | 'planning'
  | 'project-detail'
  | 'project-new'
  | 'project-check'
  | 'planning-method'
  | 'lists'
  | 'sync'
  | 'projects'
  | 'start-pick'
  | 'd-inspection'
  | 'd-defect'
  | 'defect-edit'
  | 'd-office'
  | 'e-record'
  | 'e-loading'
  | 'e-transcript'
  | 'e-check'
  | 'f-camera'
  | 'f-loading'
  | 'f-result'
  | 'f-confirm'

type IconName =
  | 'home'
  | 'list'
  | 'mic'
  | 'camera'
  | 'plus'
  | 'chevron'
  | 'building'
  | 'check'
  | 'sparkles'
  | 'send'
  | 'ruler'
  | 'material'
  | 'warning'
  | 'clock'
  | 'edit'
  | 'pin'
  | 'phone'
  | 'shield'
  | 'route'
  | 'roof'
  | 'logout'
  | 'settings'

type RoofSection = { id: string; name: string }

type Project = {
  id: string
  /** Projectnaam, e.g. "VvE Damrak" */
  name: string
  /** Opdrachtgever */
  client: string
  address: string
  city: string
  roofSections: RoofSection[]
  contact: string
  phone: string
  roofType: string
  /** m² */
  area: number | null
  /** RGS+ number (optional, for Baudex) */
  rgsReference: string
  notes: string
  completed?: boolean
  /** Who created the project (name and e-mail of the signed-in user); Baudex can filter on it */
  inspectorName?: string
  inspectorEmail?: string
  createdAt: string
}

type ProjectFields = Omit<Project, 'id' | 'createdAt' | 'roofSections' | 'completed' | 'inspectorName' | 'inspectorEmail'>

const PROJECTS_KEY = 'rooflow.projects.v1'

const toProjectDraft = (p: Project): ProjectDraft => ({
  name: p.name,
  client: p.client,
  address: p.address,
  city: p.city,
  contact: p.contact,
  phone: p.phone,
  roofType: p.roofType,
  area: p.area == null ? '' : String(p.area).replace('.', ','),
  rgsReference: p.rgsReference ?? '',
  notes: p.notes,
})

const draftToProjectFields = (d: ProjectDraft): ProjectFields => ({
  name: d.name.trim(),
  client: d.client.trim(),
  address: d.address.trim(),
  city: d.city.trim(),
  contact: d.contact.trim(),
  phone: d.phone.trim(),
  roofType: d.roofType.trim(),
  area: d.area.trim() ? parseNum(d.area) : null,
  rgsReference: d.rgsReference.trim(),
  notes: d.notes.trim(),
})

// Older stored projects have no city / roof sections: "Straat 1, Plaats" is split, and every project gets "Dakvlak 1".
// Only uses things defined above this point, because it runs while the module loads.
function normalizeProject(raw: Record<string, unknown>): Project {
  const text = (value: unknown) => (typeof value === 'string' ? value : '')
  let address = text(raw.address)
  let city = text(raw.city)
  if (typeof raw.city !== 'string' && address.includes(',')) {
    const cut = address.lastIndexOf(',')
    city = address.slice(cut + 1).trim()
    address = address.slice(0, cut).trim()
  }
  const sections = Array.isArray(raw.roofSections) && raw.roofSections.length ? (raw.roofSections as RoofSection[]) : [{ id: `${text(raw.id)}-dv1`, name: 'Dakvlak 1' }]
  return { ...(raw as unknown as Project), address, city, roofSections: sections }
}

// The old localStorage data (before the data moved to Supabase): only read, to offer the one-time upload.
function readLegacyProjects(): Project[] {
  try {
    const raw = localStorage.getItem(PROJECTS_KEY)
    const value = raw ? JSON.parse(raw) : null
    if (Array.isArray(value)) return (value as Record<string, unknown>[]).map(normalizeProject)
  } catch { /* no usable local data */ }
  return []
}

const PHOTO =
  'https://images.unsplash.com/photo-1694415847950-973e7dcca94d?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&ixlib=rb-4.1.0&q=80&w=1080'

type DefectStatus = 'Te controleren' | 'Gecontroleerd' | 'Definitief'
const STATUS_ORDER: DefectStatus[] = ['Te controleren', 'Gecontroleerd', 'Definitief']

type LocationFields = { projectName: string; client: string; address: string; city: string }
const EMPTY_LOCATION: LocationFields = { projectName: '', client: '', address: '', city: '' }


const LISTS_KEY = 'rooflow.lists.v1'


// Lists from before the data moved to Supabase (only read for the one-time upload)
function readLegacyLists(): ListsData | null {
  const lists = defaultLists()
  let found = false
  try {
    const raw = localStorage.getItem(LISTS_KEY)
    const stored = raw ? JSON.parse(raw) : null
    if (stored && Array.isArray(stored.categories) && Array.isArray(stored.materials) && Array.isArray(stored.brands) && Array.isArray(stored.actions)) {
      Object.assign(lists, stored)
      found = true
    }
  } catch { /* use the defaults */ }
  const custom = loadObject<Record<string, string[]>>(CUSTOM_DEFECTS_KEY, {})
  for (const [key, texts] of Object.entries(custom)) {
    const [categoryName, componentName] = key.split('|')
    const component = lists.categories.find((item) => item.name === categoryName)?.onderdelen.find((item) => item.label === componentName)
    if (!component || !Array.isArray(texts)) continue
    for (const text of texts) if (!component.gebreken.includes(text)) { component.gebreken.push(text); found = true }
  }
  return found ? lists : null
}

function readLegacyBundle(): db.LegacyBundle | null {
  const projects = readLegacyProjects()
  const defects = readLegacyDefects(projects)
  const appointments = loadStored<Appointment[]>('rooflow.agenda.v1', [])
  const completed = loadStored<string[]>(COMPLETED_KEY, [])
  const lists = readLegacyLists()
  const demoNames = ['Bedrijfspand Zaandam', 'Basisschool De Linde', 'Loods Amsterdam-Noord']
  const untouchedDemo = defects.length === 0 && !lists && completed.length === 0 && projects.every((item) => ['zaandam', 'purmerend', 'amsterdam'].includes(item.id) && demoNames.includes(item.name)) && appointments.every((item) => /^seed-/.test(item.id))
  if (untouchedDemo || (!projects.length && !defects.length && !appointments.length && !lists)) {
    db.clearLegacy()
    return null
  }
  return { projects, defects, appointments, completed, lists }
}


type Defect = {
  id: string
  projectId: string | null
  projectName: string
  /** Location snapshot at the time of saving (also for loose defects) */
  location: LocationFields
  roofSection: string
  category: string
  /** Who registered it (user id): a roofer may delete his own defects */
  createdBy?: string
  /** Fixed Baudex codes (BAL, BAL-TEG, BAL-TEG-01), stored with the defect; empty for own text */
  categoryCode?: string
  componentCode?: string
  defectCode?: string
  /** Inspectieonderdeel, e.g. "Lichtkoepels" */
  component: string
  /** Gebrek (standard text from the list, or own text) */
  defect: string
  action: string
  /** Length (lxb), area (m²) or length (m¹); 0 when the component needs no measurement */
  size: number
  /** Width, only for length x width */
  width?: number
  unit: string
  material: string
  brand: string
  tags: string[]
  /** Empty until the inspector fills it in (required for counted parts) */
  count: number | null
  note: string
  status: DefectStatus
  /** Photo that is not on the server yet (data URL) */
  photo?: string
  /** Path in the storage bucket "defect-photos" */
  photoPath?: string
  source: 'vast' | 'spraak' | 'foto'
  /** A defect type that was spoken but is not in the lists: proposed to the office */
  suggestedType?: string
  createdAt: string
}

const AI_SUGGESTION: Draft = { ...EMPTY_DRAFT, category: 'Dakvlak plat', component: 'Craquelé', defect: 'De dakbedekking vertoont plaatselijk fijne scheurtjes in de toplaag', action: 'Repareren', size: '1,8', unit: 'm²', material: 'SBS bitumen' }
const CUSTOM_DEFECTS_KEY = 'rooflow.customdefects.v1'
const LOCATION_KEY = 'rooflow.location.v1'

const defectOptions = (category: string, component: string) => componentOf(category, component)?.gebreken ?? []

function loadObject<T extends object>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key)
    const value = raw ? JSON.parse(raw) : null
    return value && typeof value === 'object' && !Array.isArray(value) ? ({ ...fallback, ...value } as T) : fallback
  } catch {
    return fallback
  }
}

type Session = { id: string; email: string; name: string; firstName: string; role: 'Dakdekker' | 'Kantoor' }

function toSession(user: User | null | undefined): Session | null {
  if (!user) return null
  const email = user.email ?? ''
  // The name is editable by the user (user_metadata); the role is not (app_metadata, only set with the service role)
  const meta = (user.user_metadata ?? {}) as { name?: unknown }
  const appMeta = (user.app_metadata ?? {}) as { role?: unknown }
  const metaName = typeof meta.name === 'string' ? meta.name.trim() : ''
  const name = metaName || email.split('@')[0] || 'Gebruiker'
  const role = typeof appMeta.role === 'string' && appMeta.role.toLowerCase() === 'kantoor' ? 'Kantoor' : 'Dakdekker'
  return { id: user.id, email, name, firstName: name.split(/\s+/)[0], role }
}

const MOBILE_QUERY = '(max-width: 767px)'
const VIEW_KEY = 'rooflow-view'

type ViewMode = 'phone' | 'ipad'

// Stored view choice, independent of the login session. Without a choice: pick by screen width.
function loadView(): ViewMode {
  try {
    const stored = localStorage.getItem(VIEW_KEY)
    if (stored === 'phone' || stored === 'ipad') return stored
  } catch { /* ignore */ }
  return typeof window !== 'undefined' && window.matchMedia('(min-width: 768px)').matches ? 'ipad' : 'phone'
}

/** Save button that stays visible but turns red while required fields are empty; a tap then jumps to the first empty field. */
function SaveButton({ missing, label, onSave, onBlocked }: { missing: number; label: string; onSave: () => void; onBlocked?: () => void }) {
  if (missing === 0) return <Button icon="check" onClick={onSave}>{label}</Button>
  return (
    <button type="button" className="action-button primary is-blocked" aria-disabled="true" onClick={() => { onBlocked?.(); window.setTimeout(() => focusFirstMissing(), 50) }}>
      Nog {missing} {missing === 1 ? 'veld' : 'velden'} invullen
    </button>
  )
}

function DeviceToggle({ value, onChange }: { value: ViewMode; onChange: (view: ViewMode) => void }) {
  return (
    <div className="device-toggle" aria-label="Kies apparaatweergave">
      <button type="button" className={value === 'phone' ? 'active' : ''} onClick={() => onChange('phone')}>Telefoon</button>
      <button type="button" className={value === 'ipad' ? 'active' : ''} onClick={() => onChange('ipad')}>iPad</button>
    </div>
  )
}

const DEFECTS_KEY = 'rooflow.defects.v1'
const COMPLETED_KEY = 'rooflow.completed.v1'

function loadStored<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key)
    if (!raw) return fallback
    const value = JSON.parse(raw)
    return Array.isArray(value) ? (value as T) : fallback
  } catch {
    return fallback
  }
}

function readLegacyDefects(projects: Project[]): Defect[] {
  // Older data: inspectionId/inspectionName -> projectId/projectName; no roof section/location;
  // category "Dakbedekking" -> "Dakvlak plat"; "type" -> component/defect; material "Bitumen" -> "SBS bitumen".
  const raw = loadStored<Record<string, unknown>[]>(DEFECTS_KEY, [])
  return raw.map((entry) => {
    const { inspectionId, inspectionName, type, ...rest } = entry
    const projectId = (rest.projectId ?? inspectionId ?? null) as string | null
    const project = projects.find((item) => item.id === projectId)
    const projectName = (rest.projectName ?? inspectionName ?? 'Geen project') as string
    const material = rest.material === 'Bitumen' ? 'SBS bitumen' : (rest.material as string | undefined) ?? ''
    const storedCategory = rest.category as string | undefined
    const category = !storedCategory || storedCategory === 'Dakbedekking' ? DEFAULT_CATEGORY : storedCategory
    let component = (rest.component as string | undefined) ?? ''
    let defect = rest.defect as string | undefined
    if (defect === undefined) {
      const oldType = typeof type === 'string' ? type : ''
      const isComponent = Boolean(oldType) && categoryOf(category).onderdelen.some((item) => item.label === oldType)
      component = isComponent ? oldType : ''
      defect = isComponent ? '' : oldType
    }
    return {
      ...rest,
      projectId,
      projectName,
      material,
      category,
      component,
      defect,
      action: (rest.action as string | undefined) ?? '',
      tags: Array.isArray(rest.tags) ? rest.tags : [],
      note: (rest.note as string | undefined) ?? '',
      roofSection: (rest.roofSection as string | undefined) || project?.roofSections[0]?.name || 'Dakvlak 1',
      location: (rest.location as LocationFields | undefined) ?? (project
        ? { projectName: project.name, client: project.client, address: project.address, city: project.city }
        : { ...EMPTY_LOCATION, projectName: /^Geen /.test(projectName) ? '' : projectName }),
    } as Defect
  })
}

function saveStored(key: string, value: unknown): boolean {
  try {
    localStorage.setItem(key, JSON.stringify(value))
    return true
  } catch {
    return false
  }
}

const parseNum = (value: string) => {
  const n = Number(value.replace(',', '.'))
  return Number.isFinite(n) ? n : 0
}
const fmtSize = (d: Defect) => (d.width != null ? `${fmtNum(d.size)} × ${fmtNum(d.width)} ${d.unit}` : d.size > 0 ? `${fmtNum(d.size)} ${d.unit}` : '—')
const defectTitle = (d: Defect) => d.component || d.defect
const defectSummary = (d: Defect) => [d.component ? d.defect : '', d.action, fmtSize(d)].filter((part) => part && part !== '—').join(' · ')
const defectProps = (d: Defect) => [d.material, d.brand, ...(d.tags ?? [])].filter(Boolean).join(', ')
const statusClass = (status: string) => `s${status.replace(/ /g, '-').toLowerCase()}`
const newId = () => db.uuid()



/**
 * Shrinks a photo to at most `maxSize` pixels (longest side) and returns a JPEG data URL (quality 0.8, also for HEIC sources).
 * createImageBitmap applies the EXIF orientation and decodes large iPhone photos without a huge <img>; the <img> + canvas path
 * is the fallback. The canvas is only as big as the result, which stays far below the iOS canvas limits.
 */
async function shrinkPhoto(file: File, maxSize = 1600): Promise<string> {
  const draw = (source: CanvasImageSource, width: number, height: number) => {
    if (!width || !height) throw new Error('afbeelding heeft geen afmetingen')
    const scale = Math.min(1, maxSize / Math.max(width, height))
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(width * scale))
    canvas.height = Math.max(1, Math.round(height * scale))
    const context = canvas.getContext('2d')
    if (!context) throw new Error('canvas niet beschikbaar')
    context.drawImage(source, 0, 0, canvas.width, canvas.height)
    const url = canvas.toDataURL('image/jpeg', 0.8)
    canvas.width = 0 // free the memory right away (iOS keeps canvases around)
    canvas.height = 0
    if (!url.startsWith('data:image/jpeg')) throw new Error('canvas kon geen JPEG maken')
    return url
  }
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' })
      try {
        return draw(bitmap, bitmap.width, bitmap.height)
      } finally {
        bitmap.close()
      }
    } catch {
      // Older Safari: fall back to <img> + canvas below
    }
  }
  const objectUrl = URL.createObjectURL(file)
  try {
    const image = await new Promise<HTMLImageElement>((resolve, reject) => {
      const element = new Image()
      element.onload = () => resolve(element)
      element.onerror = () => reject(new Error('afbeelding kon niet worden geladen'))
      element.src = objectUrl
    })
    return draw(image, image.naturalWidth, image.naturalHeight)
  } finally {
    URL.revokeObjectURL(objectUrl)
  }
}

function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(reader.error ?? new Error('bestand kon niet worden gelezen'))
    reader.readAsDataURL(file)
  })
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const IS_IOS = typeof navigator !== 'undefined' && (/iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1))

// The real reason in words a roofer can act on; the raw code stays in brackets
function speechErrorText(code: string, message?: string): string {
  const reasons: Record<string, string> = {
    'not-allowed': 'Geen toestemming voor de microfoon of spraakherkenning. Sta dit toe bij Instellingen › Safari › Microfoon en bij Instellingen › Privacy en beveiliging › Spraakherkenning, en probeer opnieuw.',
    'service-not-allowed': 'Spraakherkenning staat uit op dit apparaat. Zet Dicteren aan (Instellingen › Algemeen › Toetsenbord › Dicteren) en Siri, en probeer opnieuw.',
    'audio-capture': 'Er is geen microfoon beschikbaar of een andere app gebruikt hem.',
    network: 'Spraakherkenning heeft internet nodig en kon de server niet bereiken.',
    'language-not-supported': 'Nederlands wordt voor spraakherkenning niet ondersteund op dit apparaat.',
    'bad-grammar': 'Spraakherkenning kreeg een ongeldige instelling.',
  }
  return `Spraakherkenning: ${reasons[code] ?? 'er ging iets mis.'} [${code}${message ? `: ${message}` : ''}]`
}

const SpeechRec: any = typeof window !== 'undefined' ? (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition : undefined

function Icon({ name, size = 22 }: { name: IconName; size?: number }) {
  const common = {
    width: size,
    height: size,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.8,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    'aria-hidden': true,
  }
  const paths: Record<IconName, ReactNode> = {
    home: (
      <>
        <path d="m3 10 9-7 9 7" />
        <path d="M5 9v12h14V9M9 21v-7h6v7" />
      </>
    ),
    list: (
      <>
        <path d="M9 6h12M9 12h12M9 18h12" />
        <path d="M4 6h.01M4 12h.01M4 18h.01" />
      </>
    ),
    mic: (
      <>
        <rect x="8" y="2" width="8" height="13" rx="4" />
        <path d="M5 11a7 7 0 0 0 14 0M12 18v4M8 22h8" />
      </>
    ),
    camera: (
      <>
        <path d="M4 7h3l2-3h6l2 3h3a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2Z" />
        <circle cx="12" cy="14" r="4" />
      </>
    ),
    plus: <path d="M12 5v14M5 12h14" />,
    chevron: <path d="m9 18 6-6-6-6" />,
    building: (
      <>
        <path d="M4 21V5l8-3v19M12 8h8v13M2 21h20" />
        <path d="M7 7h2M7 11h2M7 15h2M15 12h2M15 16h2" />
      </>
    ),
    check: <path d="m5 12 4 4L19 6" />,
    sparkles: (
      <>
        <path d="m12 3 1.2 3.8L17 8l-3.8 1.2L12 13l-1.2-3.8L7 8l3.8-1.2L12 3Z" />
        <path d="m19 14 .7 2.3L22 17l-2.3.7L19 20l-.7-2.3L16 17l2.3-.7L19 14ZM5 13l.8 2.2L8 16l-2.2.8L5 19l-.8-2.2L2 16l2.2-.8L5 13Z" />
      </>
    ),
    send: <path d="m22 2-7 20-4-9-9-4 20-7ZM11 13 22 2" />,
    ruler: (
      <>
        <path d="m4 19 15-15 2 2L6 21H4v-2Z" />
        <path d="m13 8 3 3M10 11l2 2M7 14l3 3" />
      </>
    ),
    material: (
      <>
        <path d="m12 2 9 5-9 5-9-5 9-5Z" />
        <path d="m3 12 9 5 9-5M3 17l9 5 9-5" />
      </>
    ),
    warning: (
      <>
        <path d="M10.3 3.8 2.4 18a2 2 0 0 0 1.8 3h15.6a2 2 0 0 0 1.8-3L13.7 3.8a2 2 0 0 0-3.4 0Z" />
        <path d="M12 9v4M12 17h.01" />
      </>
    ),
    clock: (
      <>
        <circle cx="12" cy="12" r="9" />
        <path d="M12 7v5l3 2" />
      </>
    ),
    edit: (
      <>
        <path d="M12 20h9" />
        <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L8 18l-4 1 1-4Z" />
      </>
    ),
    pin: (
      <>
        <path d="M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0Z" />
        <circle cx="12" cy="10" r="2.5" />
      </>
    ),
    phone: <path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 2 .7 2.9a2 2 0 0 1-.5 2.1L8.1 9.9a16 16 0 0 0 6 6l1.2-1.2a2 2 0 0 1 2.1-.5c1 .3 1.9.6 2.9.7a2 2 0 0 1 1.7 2Z" />,
    shield: (
      <>
        <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z" />
        <path d="m9 12 2 2 4-4" />
      </>
    ),
    route: (
      <>
        <circle cx="6" cy="19" r="2" />
        <circle cx="18" cy="5" r="2" />
        <path d="M8 19h3a3 3 0 0 0 3-3V8a3 3 0 0 1 3-3" />
      </>
    ),
    settings: (
      <>
        <circle cx="12" cy="12" r="3" />
        <path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" />
      </>
    ),
    logout: <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9" />,
    roof: (
      <>
        <path d="m2.5 12 9.5-8 9.5 8" />
        <path d="M5 10.5V20h14v-9.5" />
        <path d="M8.5 20v-5.5h7V20" />
      </>
    ),
  }
  return <svg {...common}>{paths[name]}</svg>
}

const LOGO_URL = `${import.meta.env.BASE_URL}schadenberg-logo.png`
const MARK_URL = `${import.meta.env.BASE_URL}schadenberg-beeldmerk.png`

/** Full logo with wordmark. Only the width is set, so it is never distorted. */
function FullLogo() {
  return <img className="brand-logo" src={LOGO_URL} alt="Schadenberg" />
}

/** Logo mark on a white rounded chip, so it can also sit on dark blue without being recoloured. */
function MarkChip() {
  return <span className="logo-chip"><img src={MARK_URL} alt="Schadenberg" /></span>
}

function Footer() {
  return (
    <div className="home-footer">
      <span className="footer-logo-wrap"><img className="footer-logo" src={LOGO_URL} alt="Schadenberg" /></span>
      <span>RooFlow · Schadenberg Dakwerken</span>
    </div>
  )
}

function Header({
  onBack,
  onHome,
  onLogout,
  onSettings,
  label,
  user,
  logo,
}: {
  onBack: () => void
  onHome: () => void
  onLogout: () => void
  onSettings?: () => void
  label: string
  user: string
  /** Logo mark as the home button (screens without the iPad sidebar, which has the logo itself) */
  logo: boolean
}) {
  return (
    <div className="topbar">
      <button className="icon-button back-button" onClick={onBack} aria-label="Vorige scherm">
        ‹
      </button>
      <div className="topbar-center">
        <div className="topbar-label">{label}</div>
        <div className="topbar-user">{user}</div>
      </div>
      <div className="topbar-actions">
        {logo ? (
          <button className="logo-button" onClick={onHome} aria-label="Naar start"><MarkChip /></button>
        ) : (
          <button className="icon-button" onClick={onHome} aria-label="Naar start">
            <Icon name="home" size={20} />
          </button>
        )}
        {onSettings && (
          <button className="icon-button" onClick={onSettings} aria-label="Lijsten beheren">
            <Icon name="settings" size={20} />
          </button>
        )}
        <button className="icon-button" onClick={onLogout} aria-label="Uitloggen">
          <Icon name="logout" size={20} />
        </button>
      </div>
    </div>
  )
}

function LoginScreen({ view, onViewChange }: { view: ViewMode; onViewChange: (view: ViewMode) => void }) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (!supabase || busy) return
    setBusy(true)
    setError('')
    try {
      const { error: authError } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
      if (authError) {
        const message = authError.message.toLowerCase()
        if (authError.code === 'invalid_credentials' || message.includes('invalid login credentials')) {
          setError('Onjuist e-mailadres of wachtwoord')
        } else if (message.includes('not confirmed')) {
          setError('Bevestig eerst je e-mailadres via de link in je mailbox')
        } else {
          setError(`Inloggen mislukt: ${authError.message}`)
        }
      }
    } catch {
      setError('Inloggen mislukt. Controleer je internetverbinding en probeer opnieuw.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <form className="login-screen" onSubmit={submit}>
      <FullLogo />
      <div className="brand-row">
        <div>
          <div className="brand-name">RooFlow</div>
          <div className="brand-sub">Schadenberg Dakwerken</div>
        </div>
        <DeviceToggle value={view} onChange={onViewChange} />
      </div>
      <div className="login-heading">
        <div className="eyebrow">Welkom terug</div>
        <div className="hero-title">Inloggen</div>
      </div>
      <label className="login-field" htmlFor="login-email">
        <span>E-mailadres</span>
        <input id="login-email" type="email" value={email} onChange={(event) => { setEmail(event.target.value); setError('') }} autoCapitalize="none" autoCorrect="off" autoComplete="username" inputMode="email" />
      </label>
      <label className="login-field" htmlFor="login-pass">
        <span>Wachtwoord</span>
        <input id="login-pass" type="password" value={password} onChange={(event) => { setPassword(event.target.value); setError('') }} autoComplete="current-password" />
      </label>
      {error && <div className="login-error" role="alert">{error}</div>}
      <button className="action-button primary" type="submit" disabled={!email.trim() || !password || busy}>{busy ? 'Bezig…' : 'Inloggen'}</button>
    </form>
  )
}

function Button({
  children,
  onClick,
  variant = 'primary',
  disabled = false,
  icon,
}: {
  children: ReactNode
  onClick?: () => void
  variant?: 'primary' | 'secondary' | 'dark'
  disabled?: boolean
  icon?: IconName
}) {
  return (
    <button className={`action-button ${variant}`} onClick={onClick} disabled={disabled}>
      {icon && <Icon name={icon} size={19} />}
      {children}
    </button>
  )
}

function SectionTitle({ eyebrow, title, intro }: { eyebrow?: string; title: string; intro?: string }) {
  return (
    <div className="section-title">
      {eyebrow && <div className="eyebrow">{eyebrow}</div>}
      <div className="page-title">{title}</div>
      {intro && <div className="page-intro">{intro}</div>}
    </div>
  )
}

function ChipGroup({
  options,
  value,
  onChange,
}: {
  options: string[]
  value: string
  onChange: (value: string) => void
}) {
  return (
    <div className="chips">
      {options.map((option) => (
        <button
          key={option}
          className={`chip ${value === option ? 'selected' : ''}`}
          onClick={() => onChange(option)}
          aria-pressed={value === option}
        >
          {value === option && <Icon name="check" size={14} />}
          {option}
        </button>
      ))}
    </div>
  )
}

type FieldCtx = {
  /** Roof sections of the active project, or null for loose defects (free text) */
  sections: string[] | null
  unknownType: string
  onAddUnknown: () => void
  onDismissUnknown: () => void
  /** Only the office may add to the lists */
  isOffice: boolean
  photo: string | null
  onPhoto: (file: File | null) => void
}

function withCategory(draft: Draft, category: string): Draft {
  const data = categoryOf(category)
  const keep = Boolean(componentOf(category, draft.component))
  return {
    ...draft,
    category,
    component: keep ? draft.component : '',
    defect: keep ? draft.defect : '',
    unit: keep ? draft.unit : '',
    size: keep ? draft.size : '',
    width: keep ? draft.width : '',
    material: data.materials.includes(draft.material) ? draft.material : '',
    brand: data.brands.includes(draft.brand) ? draft.brand : '',
  }
}

function withComponent(draft: Draft, component: string): Draft {
  if (component === draft.component) return draft
  const kind = afmetingOf(draft.category, component)
  // A measure that was already filled in (e.g. recognized from speech) stays when it fits the new component.
  const fits = kind === 'lxb' ? ['cm', 'm'].includes(draft.unit) : draft.unit === unitForKind(kind)
  return { ...draft, component, defect: '', unit: fits ? draft.unit : unitForKind(kind), size: fits ? draft.size : '', width: kind === 'lxb' && fits ? draft.width : '' }
}

type Hints = { confidence: ParsedSpeech['confidence']; candidates: ParsedSpeech['candidates']; source: string }
const NO_HINTS: Hints = { confidence: {}, candidates: {}, source: '' }
const HintsContext = createContext<Hints>(NO_HINTS)
/** A field the parser was not sure about and that is still empty: yellow, "Controleer", the best candidates as chips */
function useUncertain(field: 'component' | 'defect' | 'action', value: string) {
  const hints = useContext(HintsContext)
  const confidence = hints.confidence[field]
  const uncertain = confidence !== undefined && confidence < CONFIDENCE_THRESHOLD && !value
  return { uncertain, candidates: uncertain ? hints.candidates[field] ?? [] : [] }
}
const CheckTag = () => <span className="field-check" role="status">Controleer</span>
function CandidateChips({ candidates, onPick }: { candidates: { value: string; label: string; category?: string }[]; onPick: (candidate: { value: string; label: string; category?: string }) => void }) {
  if (!candidates.length) return <div className="field-note">Geen suggesties: kies zelf.</div>
  return (
    <div className="candidate-chips" aria-label="Suggesties">
      {candidates.map((candidate) => (
        <button type="button" className="chip candidate" key={`${candidate.category ?? ''}|${candidate.value}`} onClick={() => onPick(candidate)}>
          {candidate.label}{candidate.category ? <small> · {candidate.category}</small> : null}
        </button>
      ))}
    </div>
  )
}

type PickProps = { draft: Draft; onChange: (draft: Draft) => void; ctx: FieldCtx }

// Required fields of a defect. On the check screens the empty ones are marked red with "Verplicht".
type MissingKey = 'roofSection' | 'component' | 'defect' | 'size' | 'width' | 'count'
function missingKeys(draft: Draft): MissingKey[] {
  const missing: MissingKey[] = []
  if (!draft.roofSection.trim()) missing.push('roofSection')
  if (!draft.component) missing.push('component')
  if (!draft.defect.trim()) missing.push('defect')
  const kind = draft.component ? afmetingOf(draft.category, draft.component) : 'geen'
  if (draft.component && isCountable(draft.category, draft.component)) {
    // Counted parts (tegels, lichtkoepels, afvoeren): Aantal is required, Afmetingen are optional
    if (!(parseInt(draft.count, 10) > 0)) missing.push('count')
  } else if (kind !== 'geen') {
    if (!(parseNum(draft.size) > 0)) missing.push('size')
    if (kind === 'lxb' && !(parseNum(draft.width) > 0)) missing.push('width')
  }
  return missing
}
const MissingContext = createContext<MissingKey[]>([])
const useMissing = (...keys: MissingKey[]) => {
  const missing = useContext(MissingContext)
  return keys.some((key) => missing.includes(key))
}
const RequiredTag = () => <span className="field-required" role="alert">Verplicht</span>

/** Scrolls to the first empty required field (inside `root`, else the whole page) and puts the focus there. */
function focusFirstMissing(root: ParentNode = document) {
  const target = root.querySelector<HTMLElement>('[data-missing="true"]')
  if (!target) return
  target.scrollIntoView({ block: 'center', behavior: 'smooth' })
  const field = target.querySelector<HTMLElement>('input, select, textarea, button')
  window.setTimeout(() => field?.focus({ preventScroll: true }), 250)
}

function SectionPick({ draft, onChange, ctx }: PickProps) {
  const missingSection = useMissing('roofSection')
  if (!ctx.sections) {
    return (
      <div className={`choice-section ${missingSection ? 'is-missing' : ''}`} data-missing={missingSection || undefined}>
        <label className="choice-title" htmlFor="draft-section"><Icon name="roof" size={19} /> Dakvlak <span>*</span>{missingSection && <RequiredTag />}</label>
        <div className="measure-input">
          <input id="draft-section" value={draft.roofSection} onChange={(event) => onChange({ ...draft, roofSection: event.target.value })} placeholder="Dakvlak 1" />
        </div>
      </div>
    )
  }
  // "Dakvlak één" / "dakvlak 01" is the existing "Dakvlak 1": no second section
  const canon = canonicalSection(draft.roofSection, ctx.sections)
  const isNew = Boolean(draft.roofSection) && !ctx.sections.includes(canon)
  return (
    <div className={`choice-section ${missingSection ? 'is-missing' : ''}`} data-missing={missingSection || undefined}>
      <div className="choice-title"><Icon name="roof" size={19} /> Dakvlak <span>*</span>{missingSection && <RequiredTag />}</div>
      <ChipGroup options={isNew ? [...ctx.sections, canon] : ctx.sections} value={canon} onChange={(roofSection) => onChange({ ...draft, roofSection })} />
      {isNew && <div className="field-note">“{draft.roofSection}” is nieuw en wordt aan het project toegevoegd.</div>}
      {!draft.roofSection && <div className="field-note">Kies het dakvlak waar het gebrek zit.</div>}
    </div>
  )
}

function CategoryPick({ draft, onChange }: Omit<PickProps, 'ctx'>) {
  return (
    <div className="choice-section">
      <div className="choice-title"><Icon name="list" size={19} /> Categorie</div>
      <ChipGroup options={CATEGORIES.map((category) => category.name)} value={draft.category} onChange={(category) => onChange(withCategory(draft, category))} />
    </div>
  )
}

function ComponentPick({ draft, onChange }: Omit<PickProps, 'ctx'>) {
  const missing = useMissing('component')
  const { uncertain, candidates } = useUncertain('component', draft.component)
  return (
    <div className={`choice-section ${uncertain ? 'is-uncertain' : missing ? 'is-missing' : ''}`} data-missing={missing || undefined}>
      <div className="choice-title"><Icon name="building" size={19} /> Onderdeel <span>*</span>{uncertain ? <CheckTag /> : missing && <RequiredTag />}</div>
      {uncertain && <CandidateChips candidates={candidates} onPick={(candidate) => onChange(withComponent(candidate.category ? withCategory(draft, candidate.category) : draft, candidate.value))} />}
      <ChipGroup options={categoryOf(draft.category).onderdelen.map((item) => item.label)} value={draft.component} onChange={(component) => onChange(withComponent(draft, component))} />
    </div>
  )
}

function DefectPick({ draft, onChange, ctx }: PickProps) {
  const [other, setOther] = useState(false)
  const options = defectOptions(draft.category, draft.component)
  const isOwnText = Boolean(draft.defect) && !options.includes(draft.defect)
  const showInput = isOwnText || (other && !options.includes(draft.defect))
  const missing = useMissing('defect')
  const { uncertain, candidates } = useUncertain('defect', draft.defect)
  return (
    <div className={`choice-section ${uncertain && draft.component ? 'is-uncertain' : missing ? 'is-missing' : ''}`} data-missing={missing || undefined}>
      <label className="choice-title" htmlFor="draft-defect"><Icon name="warning" size={19} /> Gebrek <span>*</span>{uncertain && draft.component ? <CheckTag /> : missing && <RequiredTag />}</label>
      {uncertain && draft.component && <CandidateChips candidates={candidates} onPick={(candidate) => onChange({ ...draft, defect: candidate.value })} />}
      {ctx.unknownType && !draft.defect && (
        <div className="unknown-type" role="alert">
          <strong>Onbekend type: ‘{ctx.unknownType}’</strong>
          <div className="unknown-actions">
            {ctx.isOffice && <button type="button" onClick={ctx.onAddUnknown}>Toevoegen aan lijst</button>}
            <button type="button" onClick={ctx.onDismissUnknown}>Kies uit lijst</button>
          </div>
          {!ctx.isOffice && <small>Je kunt het niet zelf aan de lijst toevoegen. Kies een gebrek uit de lijst: ‘{ctx.unknownType}’ gaat naar de opmerking en wordt als nieuw type voorgesteld aan kantoor.</small>}
        </div>
      )}
      {!draft.component ? (
        <div className="field-note">Kies eerst een onderdeel.</div>
      ) : (
        <>
          <select
            id="draft-defect"
            value={showInput ? '__other' : draft.defect}
            onChange={(event) => {
              if (event.target.value === '__other') {
                setOther(true)
                onChange({ ...draft, defect: '' })
              } else {
                setOther(false)
                onChange({ ...draft, defect: event.target.value })
              }
            }}
          >
            <option value="">Kies een gebrek</option>
            {options.map((option) => <option key={option} value={option}>{option}</option>)}
            <option value="__other">Anders (zelf typen)…</option>
          </select>
          {showInput && <input className="defect-text" aria-label="Eigen gebrek" value={draft.defect} onChange={(event) => onChange({ ...draft, defect: event.target.value })} placeholder="Beschrijf het gebrek" />}
        </>
      )}
    </div>
  )
}

function ActionPick({ draft, onChange }: Omit<PickProps, 'ctx'>) {
  const { uncertain, candidates } = useUncertain('action', draft.action)
  return (
    <div className={`choice-section ${uncertain ? 'is-uncertain' : ''}`}>
      <div className="choice-title">Actie{uncertain && <CheckTag />}</div>
      {uncertain && <CandidateChips candidates={candidates} onPick={(candidate) => onChange({ ...draft, action: candidate.value })} />}
      <ChipGroup options={ACTIONS} value={draft.action} onChange={(action) => onChange({ ...draft, action })} />
    </div>
  )
}

function MeasureField({ draft, onChange }: Omit<PickProps, 'ctx'>) {
  if (!draft.component) return null
  const kind = afmetingOf(draft.category, draft.component)
  if (kind === 'geen') return null
  return <MeasureBody draft={draft} onChange={onChange} kind={kind} />
}

function MeasureBody({ draft, onChange, kind }: Omit<PickProps, 'ctx'> & { kind: Afmeting }) {
  const missing = useMissing('size', 'width')
  const optional = isCountable(draft.category, draft.component)
  return (
    <div className={`choice-section ${missing ? 'is-missing' : ''}`} data-missing={missing || undefined}>
      <div className="choice-title"><Icon name="ruler" size={19} /> Afmetingen (totaal) {optional ? <small>(optioneel)</small> : <span>*</span>}{missing && <RequiredTag />}</div>
      {kind === 'lxb' ? (
        <div className="measure-row">
          <div className="measure-lxb">
            <input aria-label="Lengte" value={draft.size} onChange={(event) => onChange({ ...draft, size: event.target.value })} inputMode="decimal" placeholder="lengte" />
            <b>×</b>
            <input aria-label="Breedte" value={draft.width} onChange={(event) => onChange({ ...draft, width: event.target.value })} inputMode="decimal" placeholder="breedte" />
          </div>
          <div className="unit-picker">
            {['cm', 'm'].map((item) => <button type="button" key={item} className={draft.unit === item ? 'selected' : ''} onClick={() => onChange({ ...draft, unit: item })}>{item}</button>)}
          </div>
        </div>
      ) : (
        <div className="measure-input">
          <input id="draft-size" aria-label={kind === 'oppervlakte' ? 'Oppervlakte' : 'Lengte'} value={draft.size} onChange={(event) => onChange({ ...draft, size: event.target.value })} inputMode="decimal" placeholder="0,0" />
          <span>{draft.unit || unitForKind(kind)}</span>
        </div>
      )}
    </div>
  )
}

function PropertiesField({ draft, onChange }: Omit<PickProps, 'ctx'>) {
  const [text, setText] = useState('')
  const category = categoryOf(draft.category)
  const presets = componentOf(draft.category, draft.component)?.eigenschappen ?? []
  const shown = [...presets, ...draft.tags.filter((tag) => !presets.includes(tag))]
  const toggle = (tag: string) => onChange({ ...draft, tags: draft.tags.includes(tag) ? draft.tags.filter((item) => item !== tag) : [...draft.tags, tag] })
  const add = () => {
    const tag = text.trim()
    if (tag && !draft.tags.some((item) => item.toLowerCase() === tag.toLowerCase())) onChange({ ...draft, tags: [...draft.tags, tag] })
    setText('')
  }
  return (
    <div className="choice-section">
      <div className="choice-title">Eigenschappen</div>
      {category.materials.length > 0 && (
        <>
          <div className="choice-sub">Materiaal</div>
          <ChipGroup options={category.materials} value={draft.material} onChange={(material) => onChange({ ...draft, material })} />
          <div className="choice-sub">Merk</div>
          <ChipGroup options={category.brands} value={draft.brand} onChange={(brand) => onChange({ ...draft, brand })} />
        </>
      )}
      {shown.length > 0 && (
        <>
          {category.materials.length > 0 && <div className="choice-sub">Overig</div>}
          <div className="chips">
            {shown.map((tag) => (
              <button type="button" key={tag} className={`chip ${draft.tags.includes(tag) ? 'selected' : ''}`} aria-pressed={draft.tags.includes(tag)} onClick={() => toggle(tag)}>
                {draft.tags.includes(tag) && <Icon name="check" size={14} />}{tag}
              </button>
            ))}
          </div>
        </>
      )}
      <div className="tag-add">
        <input aria-label="Eigen eigenschap" value={text} onChange={(event) => setText(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); add() } }} placeholder="Eigen eigenschap, bijv. 120 cm hoog" />
        <button type="button" onClick={add} disabled={!text.trim()}>Toevoegen</button>
      </div>
    </div>
  )
}

/** The only way a photo is taken: a visible label around the file input (no programmatic click, which phones block). */
function PhotoCapture({ onFile, className, label, children }: { onFile: (file: File) => void; className: string; label?: string; children: ReactNode }) {
  return (
    <label className={className} aria-label={label}>
      <input
        className="sr-only"
        type="file"
        accept="image/*"
        capture="environment"
        onChange={(event) => {
          const file = event.target.files?.[0]
          event.target.value = ''
          if (file) onFile(file)
        }}
      />
      {children}
    </label>
  )
}

function PhotoField({ ctx }: { ctx: FieldCtx }) {
  return (
    <div className="choice-section">
      <div className="choice-title"><Icon name="camera" size={19} /> Foto</div>
      {ctx.photo && <img className="photo-preview" src={ctx.photo} alt="Foto van het gebrek" />}
      <div className="photo-actions">
        <PhotoCapture className="photo-pick" onFile={ctx.onPhoto}>
          <Icon name="camera" size={18} /> {ctx.photo ? 'Andere foto' : 'Foto maken'}
        </PhotoCapture>
        {ctx.photo && <button type="button" className="photo-remove" onClick={() => ctx.onPhoto(null)}>Verwijderen</button>}
      </div>
    </div>
  )
}

function CountField({ draft, onChange }: Omit<PickProps, 'ctx'>) {
  const missing = useMissing('count')
  const required = Boolean(draft.component) && isCountable(draft.category, draft.component)
  return (
    <div className={`choice-section ${missing ? 'is-missing' : ''}`} data-missing={missing || undefined}>
      <label className="choice-title" htmlFor="draft-count">Aantal {required && <span>*</span>}{missing && <RequiredTag />}</label>
      <div className="measure-input">
        <input id="draft-count" value={draft.count} onChange={(event) => onChange({ ...draft, count: event.target.value.replace(/\D/g, '') })} inputMode="numeric" />
        <span>st</span>
      </div>
    </div>
  )
}

function DraftFields({ draft, onChange, ctx, mark = false, hidePhoto = false, hints = NO_HINTS }: PickProps & { mark?: boolean; hidePhoto?: boolean; hints?: Hints }) {
  return (
    <HintsContext.Provider value={hints}>
    <MissingContext.Provider value={mark ? missingKeys(draft) : []}>
      <SectionPick draft={draft} onChange={onChange} ctx={ctx} />
      <CategoryPick draft={draft} onChange={onChange} />
      <ComponentPick draft={draft} onChange={onChange} />
      <DefectPick draft={draft} onChange={onChange} ctx={ctx} />
      <ActionPick draft={draft} onChange={onChange} />
      <MeasureField draft={draft} onChange={onChange} />
      <PropertiesField draft={draft} onChange={onChange} />
      <CountField draft={draft} onChange={onChange} />
      <div className="choice-section">
        <label className="choice-title" htmlFor="draft-note">Opmerking</label>
        <textarea id="draft-note" className="transcript-edit" rows={3} value={draft.note} onChange={(event) => onChange({ ...draft, note: event.target.value })} placeholder="Wat niet in een vast veld past" />
      </div>
      {!hidePhoto && <PhotoField ctx={ctx} />}
    </MissingContext.Provider>
    </HintsContext.Provider>
  )
}

function LocationCard({ location, editable, onChange }: { location: LocationFields; editable: boolean; onChange: (location: LocationFields) => void }) {
  const rows: [keyof LocationFields, string][] = [['projectName', 'Projectnaam'], ['client', 'Opdrachtgever'], ['address', 'Adres'], ['city', 'Plaats']]
  return (
    <div className="location-card">
      {rows.map(([key, label]) =>
        editable ? (
          <label key={key}>
            <span>{label}</span>
            <input value={location[key]} onChange={(event) => onChange({ ...location, [key]: event.target.value })} />
          </label>
        ) : (
          <div key={key}>
            <span>{label}</span>
            <strong>{location[key] || '—'}</strong>
          </div>
        ),
      )}
    </div>
  )
}

function groupDefects(list: Defect[], projectName: (defect: Defect) => string) {
  const groups = new Map<string, { key: string; project: string; section: string; items: Defect[] }>()
  for (const defect of list) {
    const project = projectName(defect)
    const key = `${defect.projectId ?? project}|${defect.roofSection}`
    const group = groups.get(key) ?? { key, project, section: defect.roofSection, items: [] }
    group.items.push(defect)
    groups.set(key, group)
  }
  return [...groups.values()].sort((a, b) => a.project.localeCompare(b.project, 'nl') || a.section.localeCompare(b.section, 'nl', { numeric: true }))
}

type EditorInit = { id?: string; projectId: string; date: string; time: string }

const DAY_NAMES = ['Ma', 'Di', 'Wo', 'Do', 'Vr']
const MONTH_NAMES = ['jan', 'feb', 'mrt', 'apr', 'mei', 'jun', 'jul', 'aug', 'sep', 'okt', 'nov', 'dec']
const shortDate = (d: Date) => `${d.getDate()} ${MONTH_NAMES[d.getMonth()]}`

function AgendaView({
  appointments,
  projects,
  completed,
  weekOffset,
  onWeek,
  onNewProject,
  onOpenProject,
  onEditAppointment,
  onNewAppointment,
  compact,
}: {
  appointments: Appointment[]
  projects: Project[]
  completed: string[]
  weekOffset: number
  onWeek: (offset: number) => void
  onNewProject: () => void
  onOpenProject: (id: string) => void
  onEditAppointment: (appointment: Appointment) => void
  onNewAppointment: (date: string) => void
  /** Phone view: one day at a time */
  compact: boolean
}) {
  const todayIso = toISODate(new Date())
  const weekdayToday = (new Date().getDay() + 6) % 7
  const todayIndex = weekdayToday < 5 ? weekdayToday : 0
  const [dayIndex, setDayIndex] = useState(todayIndex)
  const touchStart = useRef<{ x: number; y: number } | null>(null)
  const step = (delta: number) => {
    const next = dayIndex + delta
    if (next < 0) { onWeek(weekOffset - 1); setDayIndex(4) }
    else if (next > 4) { onWeek(weekOffset + 1); setDayIndex(0) }
    else setDayIndex(next)
  }
  const goToday = () => { onWeek(0); setDayIndex(todayIndex) }
  const monday = addDays(startOfWeek(new Date()), weekOffset * 7)
  const days = DAY_NAMES.map((_, index) => addDays(monday, index))
  const projectOf = (id: string) => projects.find((project) => project.id === id)

  return (
    <div className={`screen-content agenda ${compact ? 'compact' : ''}`}>
      <div className="agenda-source"><Icon name="clock" size={15} /> Lokale agenda (PCA-koppeling in onderzoek)</div>
      <div className="agenda-head">
        <SectionTitle eyebrow={`Week ${isoWeekNumber(monday)}`} title="Agenda" intro={`${shortDate(days[0])} – ${shortDate(days[4])}`} />
        <button className="action-button primary agenda-new" onClick={onNewProject}>+ Nieuw project</button>
      </div>
      <div className="week-nav">
        <button onClick={() => onWeek(weekOffset - 1)} aria-label="Vorige week">‹</button>
        <button className="today" onClick={compact ? goToday : () => onWeek(0)} disabled={weekOffset === 0 && (!compact || dayIndex === todayIndex)}>Vandaag</button>
        <button onClick={() => onWeek(weekOffset + 1)} aria-label="Volgende week">›</button>
      </div>
      {compact ? (
        <>
          <div className="day-strip" role="tablist" aria-label="Dag kiezen">
            {days.map((day, index) => {
              const iso = toISODate(day)
              const count = appointments.filter((appointment) => appointment.date === iso).length
              return (
                <button key={iso} type="button" role="tab" aria-selected={dayIndex === index} className={`${dayIndex === index ? 'active' : ''} ${iso === todayIso ? 'is-today' : ''}`} onClick={() => setDayIndex(index)}>
                  <span>{DAY_NAMES[index]}</span>
                  <strong>{day.getDate()}</strong>
                  <i className={count ? 'has-items' : ''} aria-label={count ? `${count} afspraken` : undefined} />
                </button>
              )
            })}
          </div>
          <div
            className="day-panel"
            onTouchStart={(event) => { touchStart.current = { x: event.touches[0].clientX, y: event.touches[0].clientY } }}
            onTouchEnd={(event) => {
              const start = touchStart.current
              touchStart.current = null
              if (!start) return
              const dx = event.changedTouches[0].clientX - start.x
              const dy = event.changedTouches[0].clientY - start.y
              if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) step(dx < 0 ? 1 : -1)
            }}
          >
            <div className="day-panel-title">{['Maandag', 'Dinsdag', 'Woensdag', 'Donderdag', 'Vrijdag'][dayIndex]} {shortDate(days[dayIndex])}</div>
            {appointments.filter((appointment) => appointment.date === toISODate(days[dayIndex])).length === 0 && <div className="day-empty">Geen afspraken</div>}
            {appointments.filter((appointment) => appointment.date === toISODate(days[dayIndex])).map((appointment) => {
              const project = projectOf(appointment.projectId)
              return (
                <button key={appointment.id} className="appt-card" onClick={() => onEditAppointment(appointment)}>
                  <span className="appt-time">{appointment.time}</span>
                  <strong>{project?.name ?? 'Project verwijderd'}</strong>
                  {project?.address && <small>{[project.address, project.city].filter(Boolean).join(', ')}</small>}
                  {project && completed.includes(project.id) && <em>Afgerond</em>}
                </button>
              )
            })}
            <button className="day-add" onClick={() => onNewAppointment(toISODate(days[dayIndex]))}>+ Afspraak</button>
          </div>
        </>
      ) : (
      <div className="week-grid">
        {days.map((day, index) => {
          const iso = toISODate(day)
          const items = appointments.filter((appointment) => appointment.date === iso)
          return (
            <section key={iso} className={`day-col ${iso === todayIso ? 'is-today' : ''}`}>
              <div className="day-head"><strong>{DAY_NAMES[index]}</strong><span>{shortDate(day)}</span></div>
              {items.length === 0 && <div className="day-empty">Geen afspraken</div>}
              {items.map((appointment) => {
                const project = projectOf(appointment.projectId)
                return (
                  <button key={appointment.id} className="appt-card" onClick={() => onEditAppointment(appointment)}>
                    <span className="appt-time">{appointment.time}</span>
                    <strong>{project?.name ?? 'Project verwijderd'}</strong>
                    {project?.address && <small>{[project.address, project.city].filter(Boolean).join(', ')}</small>}
                    {project && completed.includes(project.id) && <em>Afgerond</em>}
                  </button>
                )
              })}
              <button className="day-add" onClick={() => onNewAppointment(iso)}>+ Afspraak</button>
            </section>
          )
        })}
      </div>
      )}
      <div className="agenda-projects-head">
        <div className="page-title">Projecten</div>
        <small>{projects.length} totaal</small>
      </div>
      {projects.length === 0 && <div className="office-empty">Nog geen projecten. Maak er een met “+ Nieuw project”.</div>}
      <div className="project-list">
        {projects.map((project) => (
          <button key={project.id} className="project-card" onClick={() => onOpenProject(project.id)}>
            <div>
              <strong>{project.name}</strong>
              <small>{[project.client, [project.address, project.city].filter(Boolean).join(', ')].filter(Boolean).join(' · ') || 'Geen adres'}</small>
              <span>{[project.roofType, project.area != null ? `${String(project.area).replace('.', ',')} m²` : ''].filter(Boolean).join(' · ')}</span>
            </div>
            <Icon name="chevron" size={17} />
          </button>
        ))}
      </div>
    </div>
  )
}

function AppointmentEditor({
  initial,
  projects,
  onSave,
  onDelete,
  onOpenProject,
  onClose,
}: {
  initial: EditorInit
  projects: Project[]
  onSave: (appointment: Appointment) => void
  onDelete: (id: string) => void
  onOpenProject: (id: string) => void
  onClose: () => void
}) {
  const [form, setForm] = useState(initial)
  const [error, setError] = useState('')
  const isEdit = Boolean(initial.id)

  const save = () => {
    if (!form.projectId) return setError('Kies een project')
    if (!form.date) return setError('Kies een datum')
    const weekday = parseISODate(form.date).getDay()
    if (weekday === 0 || weekday === 6) return setError('Kies een werkdag (ma–vr)')
    if (!/^\d{2}:\d{2}$/.test(form.time)) return setError('Kies een tijd')
    onSave({ id: form.id ?? newId(), projectId: form.projectId, date: form.date, time: form.time })
  }

  return (
    <div className="modal-backdrop" onClick={onClose} role="presentation">
      <div className="modal-sheet" role="dialog" aria-modal="true" aria-label={isEdit ? 'Afspraak wijzigen' : 'Afspraak toevoegen'} onClick={(event) => event.stopPropagation()}>
        <div className="page-title">{isEdit ? 'Afspraak wijzigen' : 'Afspraak toevoegen'}</div>
        {projects.length === 0 ? (
          <div className="required-note">Maak eerst een project aan.</div>
        ) : (
          <>
            <label className="login-field" htmlFor="appt-project">
              <span>Project</span>
              <select id="appt-project" value={form.projectId} onChange={(event) => { setForm({ ...form, projectId: event.target.value }); setError('') }}>
                {!form.projectId && <option value="">Kies een project</option>}
                {projects.map((project) => <option key={project.id} value={project.id}>{project.name}</option>)}
              </select>
            </label>
            <div className="modal-row">
              <label className="login-field" htmlFor="appt-date">
                <span>Datum</span>
                <input id="appt-date" type="date" value={form.date} onChange={(event) => { setForm({ ...form, date: event.target.value }); setError('') }} />
              </label>
              <label className="login-field" htmlFor="appt-time">
                <span>Tijd</span>
                <input id="appt-time" type="time" value={form.time} onChange={(event) => { setForm({ ...form, time: event.target.value }); setError('') }} />
              </label>
            </div>
          </>
        )}
        {error && <div className="login-error" role="alert">{error}</div>}
        <button className="action-button primary" onClick={save} disabled={projects.length === 0}>Opslaan</button>
        {isEdit && form.projectId && <button className="action-button secondary" onClick={() => onOpenProject(form.projectId)}>Open project</button>}
        {isEdit && <button className="action-button secondary danger" onClick={() => { if (window.confirm('Afspraak verwijderen?')) onDelete(form.id as string) }}>Verwijderen</button>}
        <button className="action-button secondary" onClick={onClose}>Annuleren</button>
      </div>
    </div>
  )
}

/** roofTypeCandidates: a roof type was spoken that is not in the list; the field is yellow with these chips until one is chosen */
function ProjectForm({ draft, onChange, roofTypeCandidates = null }: { draft: ProjectDraft; onChange: (draft: ProjectDraft) => void; roofTypeCandidates?: string[] | null }) {
  const checkRoofType = roofTypeCandidates !== null && !draft.roofType
  const set = (patch: Partial<ProjectDraft>) => onChange({ ...draft, ...patch })
  const field = (id: keyof ProjectDraft, label: string, extra: { type?: string; inputMode?: 'decimal' | 'tel'; list?: string; autoComplete?: string } = {}) => (
    <label className="login-field" htmlFor={`pf-${id}`}>
      <span>{label}</span>
      <input id={`pf-${id}`} value={draft[id]} onChange={(event) => set({ [id]: event.target.value } as Partial<ProjectDraft>)} {...extra} />
    </label>
  )
  return (
    <div className="project-form">
      {field('name', 'Projectnaam * (bijv. VvE Damrak)')}
      {field('client', 'Opdrachtgever')}
      {field('address', 'Adres')}
      {field('city', 'Plaats')}
      {field('contact', 'Contactpersoon')}
      {field('phone', 'Telefoon', { type: 'tel', inputMode: 'tel' })}
      <div className={checkRoofType ? 'roof-type-check' : undefined}>
        <label className="login-field" htmlFor="pf-roofType">
          <span>Daktype{checkRoofType && <CheckTag />}</span>
          <select id="pf-roofType" value={draft.roofType} onChange={(event) => set({ roofType: event.target.value })}>
            <option value="">Kies een daktype</option>
            {/* A type that is no longer in the list (older projects) stays selectable */}
            {draft.roofType && !ROOF_TYPES.some((type) => type.toLowerCase() === draft.roofType.toLowerCase()) && <option value={draft.roofType}>{draft.roofType}</option>}
            {ROOF_TYPES.map((type) => <option key={type} value={type}>{type}</option>)}
          </select>
        </label>
        {checkRoofType && <CandidateChips candidates={roofTypeCandidates.map((type) => ({ value: type, label: type }))} onPick={(candidate) => set({ roofType: candidate.value })} />}
      </div>
      {field('area', 'Oppervlakte (m²)', { inputMode: 'decimal' })}
      {field('rgsReference', 'RGS+ objectnaam (optioneel)')}
      <label className="login-field wide" htmlFor="pf-notes">
        <span>Notities</span>
        <textarea id="pf-notes" rows={3} value={draft.notes} onChange={(event) => set({ notes: event.target.value })} />
      </label>
    </div>
  )
}

function ProjectDetail({
  project,
  defects,
  safety,
  onToggleSafety,
  onUpdate,
  onSections,
  onPlan,
  onStart,
  onOpenDefect,
  onDelete,
}: {
  project: Project
  defects: Defect[]
  safety: Record<string, boolean>
  onToggleSafety: (item: string) => void
  onUpdate: (id: string, fields: ProjectFields) => void
  onSections: (id: string, sections: RoofSection[]) => void
  onPlan: () => void
  onStart: () => void
  onOpenDefect: (defect: Defect) => void
  /** Only given for the office */
  onDelete?: () => void
}) {
  const [form, setForm] = useState<ProjectDraft>(() => toProjectDraft(project))
  const [sections, setSections] = useState<RoofSection[]>(project.roofSections)
  const change = (next: ProjectDraft) => {
    setForm(next)
    onUpdate(project.id, draftToProjectFields(next))
  }
  const changeSections = (next: RoofSection[]) => {
    setSections(next)
    // An empty name is only allowed while typing: the project keeps the last non-empty name.
    onSections(project.id, next.map((section) => ({ ...section, name: section.name.trim() || project.roofSections.find((item) => item.id === section.id)?.name || section.name })))
  }
  const addSection = () => changeSections([...sections, { id: newId(), name: `Dakvlak ${sections.length + 1}` }])
  return (
    <div className="project-detail">
      <SectionTitle eyebrow={`Aangemaakt op ${new Date(project.createdAt).toLocaleDateString('nl-NL')}`} title={form.name.trim() || project.name} intro="Wijzigingen worden automatisch opgeslagen." />
      <ProjectForm draft={form} onChange={change} />
      <section className="detail-card roof-sections">
        <div className="detail-card-title"><Icon name="roof" size={17} /> Dakvlakken ({sections.length})</div>
        {sections.map((section) => (
          <label className="section-row" key={section.id}>
            <input value={section.name} aria-label="Naam dakvlak" onChange={(event) => changeSections(sections.map((item) => (item.id === section.id ? { ...item, name: event.target.value } : item)))} />
            <small>{defects.filter((defect) => defect.roofSection === section.name).length} gebreken</small>
          </label>
        ))}
        <button className="action-button secondary" onClick={addSection}>+ Dakvlak toevoegen</button>
      </section>
      <section className="detail-card project-defects">
        <div className="detail-card-title">Gebreken van dit project ({defects.length})</div>
        {defects.length === 0 && <small className="sidebar-empty">Nog geen gebreken geregistreerd.</small>}
        {groupDefects(defects, () => project.name).map((group) => (
          <div className="defect-group" key={group.key}>
            <div className="defect-group-head">{group.section} <small>({group.items.length})</small></div>
            {group.items.map((defect) => (
              <button type="button" className="project-defect" key={defect.id} onClick={() => onOpenDefect(defect)} aria-label={`Open gebrek: ${defectTitle(defect)}`}>
                <strong>{defectTitle(defect)}</strong>
                <span>{defectSummary(defect)}</span>
                <b>{defect.status}</b>
                <Icon name="chevron" size={16} />
              </button>
            ))}
          </div>
        ))}
      </section>
      <section className="detail-card safety-card">
        <div className="detail-card-title"><Icon name="shield" size={17} /> Veiligheidscheck</div>
        <div className="safety-options">
          {['Helm', 'Harnas', 'Ladder'].map((item) => (
            <button key={item} className={safety[item] ? 'checked' : ''} onClick={() => onToggleSafety(item)}>
              <span>{safety[item] && <Icon name="check" size={15} />}</span>{item}
            </button>
          ))}
        </div>
      </section>
      <Button variant="secondary" onClick={onPlan}>Afspraak inplannen</Button>
      <Button onClick={onStart}>Start inspectie</Button>
      {onDelete && <button type="button" className="action-button secondary danger project-delete" onClick={onDelete}>Project verwijderen</button>}
    </div>
  )
}

type ListsTab = 'gebreken' | 'materialen' | 'merken' | 'eigenschappen' | 'acties' | 'daktypen'

const ListsTabs: [ListsTab, string][] = [['gebreken', 'Gebreken'], ['materialen', 'Materialen'], ['merken', 'Merken'], ['eigenschappen', 'Eigenschappen'], ['acties', 'Acties'], ['daktypen', 'Daktypen']]

const sameText = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase()

function confirmDelete(label: string, used: number) {
  const warning = used > 0 ? `\n\nLet op: dit wordt gebruikt in ${used} ${used === 1 ? 'gebrek' : 'gebreken'}. Bestaande gebreken behouden hun waarde.` : ''
  return window.confirm(`“${label}” verwijderen?${warning}`)
}

/** One editable name: renames when the field loses focus, with a delete button and a usage count. */
function NameRow({ value, usage, others, onRename, onDelete, multiline = false, children }: {
  value: string
  usage: number
  others: string[]
  onRename: (next: string) => void
  onDelete: () => void
  multiline?: boolean
  children?: ReactNode
}) {
  const [text, setText] = useState(value)
  const [error, setError] = useState('')
  useEffect(() => setText(value), [value])
  const commit = () => {
    const next = text.trim()
    if (!next) { setText(value); setError(''); return }
    if (next === value) { setError(''); return }
    if (others.some((other) => sameText(other, next))) { setError('Deze naam bestaat al'); return }
    setError('')
    onRename(next)
  }
  return (
    <div className="list-row">
      <div className="list-row-main">
        {multiline ? (
          <textarea rows={2} value={text} aria-label="Naam" onChange={(event) => setText(event.target.value)} onBlur={commit} />
        ) : (
          <input value={text} aria-label="Naam" onChange={(event) => setText(event.target.value)} onBlur={commit} onKeyDown={(event) => { if (event.key === 'Enter') event.currentTarget.blur() }} />
        )}
        {usage > 0 && <small className="list-usage">{usage}× in gebreken</small>}
        <button type="button" className="list-delete" onClick={onDelete}>Verwijderen</button>
      </div>
      {error && <div className="list-error" role="alert">{error}</div>}
      {children}
    </div>
  )
}

function AddRow({ placeholder, others, onAdd, label = 'Toevoegen' }: { placeholder: string; others: string[]; onAdd: (text: string) => void; label?: string }) {
  const [text, setText] = useState('')
  const [error, setError] = useState('')
  const add = () => {
    const next = text.trim()
    if (!next) return
    if (others.some((other) => sameText(other, next))) { setError('Deze naam bestaat al'); return }
    setError('')
    onAdd(next)
    setText('')
  }
  return (
    <div className="list-add">
      <div className="tag-add">
        <input value={text} aria-label={placeholder} placeholder={placeholder} onChange={(event) => { setText(event.target.value); setError('') }} onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); add() } }} />
        <button type="button" onClick={add} disabled={!text.trim()}>{label}</button>
      </div>
      {error && <div className="list-error" role="alert">{error}</div>}
    </div>
  )
}

function StringListEditor({ items, usageOf, onChange, placeholder, multiline = false }: { items: string[]; usageOf: (item: string) => number; onChange: (items: string[]) => void; placeholder: string; multiline?: boolean }) {
  return (
    <div className="list-editor">
      {items.length === 0 && <div className="field-note">Nog niets in deze lijst.</div>}
      {items.map((item, index) => (
        <NameRow
          key={`${index}-${item}`}
          value={item}
          usage={usageOf(item)}
          others={items.filter((_, other) => other !== index)}
          multiline={multiline}
          onRename={(next) => onChange(items.map((value, other) => (other === index ? next : value)))}
          onDelete={() => { if (confirmDelete(item, usageOf(item))) onChange(items.filter((_, other) => other !== index)) }}
        />
      ))}
      <AddRow placeholder={placeholder} others={items} onAdd={(text) => onChange([...items, text])} />
    </div>
  )
}

/** Materials and brands: a name plus aliases (spoken variants) */
function AliasListEditor({ items, usageOf, onChange, placeholder }: { items: ListItem[]; usageOf: (name: string) => number; onChange: (items: ListItem[]) => void; placeholder: string }) {
  const update = (index: number, patch: Partial<ListItem>) => onChange(items.map((item, other) => (other === index ? { ...item, ...patch } : item)))
  return (
    <div className="list-editor">
      {items.map((item, index) => (
        <NameRow
          key={`${index}-${item.name}`}
          value={item.name}
          usage={usageOf(item.name)}
          others={items.filter((_, other) => other !== index).map((other) => other.name)}
          onRename={(name) => update(index, { name })}
          onDelete={() => { if (confirmDelete(item.name, usageOf(item.name))) onChange(items.filter((_, other) => other !== index)) }}
        >
          <div className="alias-line">
            <span>Aliassen</span>
            {item.aliases.length === 0 && <small>geen</small>}
            {item.aliases.map((alias) => (
              <button type="button" key={alias} className="alias-chip" aria-label={`Alias ${alias} verwijderen`} onClick={() => update(index, { aliases: item.aliases.filter((value) => value !== alias) })}>{alias} ✕</button>
            ))}
          </div>
          <AddRow placeholder="Alias, zoals het gesproken wordt (bijv. ie ko pal)" others={item.aliases} label="Alias toevoegen" onAdd={(alias) => update(index, { aliases: [...item.aliases, alias.toLowerCase()] })} />
        </NameRow>
      ))}
      <AddRow placeholder={placeholder} others={items.map((item) => item.name)} onAdd={(name) => onChange([...items, { name, aliases: [] }])} />
    </div>
  )
}

function ListsManager({ lists, defects, projects, custom, unsynced, onChange, onReset, suggestions, onSuggestion }: { lists: ListsData; defects: Defect[]; projects: Project[]; custom: boolean; unsynced: boolean; onChange: (lists: ListsData) => void; onReset: () => void; suggestions: { id: string; category: string; component: string; text: string }[]; onSuggestion: (suggestion: { category: string; component: string; text: string }, add: boolean) => void }) {
  const [tab, setTab] = useState<ListsTab>('gebreken')
  const [categoryName, setCategoryName] = useState(DEFAULT_CATEGORY)
  const [componentName, setComponentName] = useState('')
  const category = lists.categories.find((item) => item.name === categoryName) ?? lists.categories[0]
  const component = category?.onderdelen.find((item) => item.label === componentName) ?? category?.onderdelen[0]

  const setCategory = (name: string, patch: Partial<ListCategory>) => onChange({ ...lists, categories: lists.categories.map((item) => (item.name === name ? { ...item, ...patch } : item)) })
  const setComponent = (label: string, patch: Partial<ComponentData>) =>
    setCategory(category.name, { onderdelen: category.onderdelen.map((item) => (item.label === label ? { ...item, ...patch } : item)) })

  const countWhere = (test: (defect: Defect) => boolean) => defects.filter(test).length
  const countProjects = (test: (project: Project) => boolean) => projects.filter(test).length
  const inCategory = (defect: Defect) => defect.category === category?.name
  const inComponent = (defect: Defect) => inCategory(defect) && defect.component === component?.label

  const pickers = (withComponent: boolean) => (
    <>
      <div className="choice-sub">Categorie</div>
      <ChipGroup options={lists.categories.map((item) => item.name)} value={category?.name ?? ''} onChange={(name) => { setCategoryName(name); setComponentName('') }} />
      {withComponent && category && (
        <>
          <div className="choice-sub">Onderdeel</div>
          <ChipGroup options={category.onderdelen.map((item) => item.label)} value={component?.label ?? ''} onChange={setComponentName} />
        </>
      )}
    </>
  )

  return (
    <div className="lists-manager">
      <div className="lists-tabs" role="tablist">
        {ListsTabs.map(([id, label]) => (
          <button key={id} type="button" role="tab" aria-selected={tab === id} className={tab === id ? 'active' : ''} onClick={() => setTab(id)}>{label}</button>
        ))}
      </div>

      {tab === 'gebreken' && suggestions.length > 0 && (
        <section className="detail-card suggestions">
          <div className="detail-card-title">Nieuwe types voorgesteld door dakdekkers</div>
          {[...new Map(suggestions.map((item) => [`${item.category}|${item.component}|${item.text}`, item])).values()].map((item) => (
            <div className="suggestion-row" key={`${item.category}|${item.component}|${item.text}`}>
              <span><strong>“{item.text}”</strong><small>{item.component ? `${item.category} › ${item.component}` : 'Onderdeel onbekend'}</small></span>
              <button type="button" disabled={!item.component} onClick={() => onSuggestion(item, true)}>Toevoegen aan lijst</button>
              <button type="button" onClick={() => onSuggestion(item, false)}>Negeren</button>
            </div>
          ))}
        </section>
      )}

      {tab === 'gebreken' && category && (
        <section className="detail-card">
          {pickers(true)}
          <div className="choice-sub">Categorie bewerken</div>
          <NameRow
            value={category.name}
            usage={countWhere(inCategory)}
            others={lists.categories.filter((item) => item !== category).map((item) => item.name)}
            onRename={(name) => { setCategory(category.name, { name }); setCategoryName(name) }}
            onDelete={() => { if (lists.categories.length > 1 && confirmDelete(category.name, countWhere(inCategory))) { onChange({ ...lists, categories: lists.categories.filter((item) => item !== category) }); setCategoryName('') } }}
          />
          <AddRow placeholder="Nieuwe categorie" others={lists.categories.map((item) => item.name)} onAdd={(name) => { onChange({ ...lists, categories: [...lists.categories, { name, materialAndBrand: false, onderdelen: [] }] }); setCategoryName(name) }} />
          {component && (
            <>
              <div className="choice-sub">Onderdeel bewerken</div>
              <NameRow
                value={component.label}
                usage={countWhere(inComponent)}
                others={category.onderdelen.filter((item) => item !== component).map((item) => item.label)}
                onRename={(label) => { setComponent(component.label, { label, name: label }); setComponentName(label) }}
                onDelete={() => { if (confirmDelete(component.label, countWhere(inComponent))) { setCategory(category.name, { onderdelen: category.onderdelen.filter((item) => item !== component) }); setComponentName('') } }}
              >
                <label className="list-afmeting">
                  <span>Afmetingen</span>
                  <select value={component.afmeting} onChange={(event) => setComponent(component.label, { afmeting: event.target.value as Afmeting })}>
                    <option value="lxb">lengte × breedte</option>
                    <option value="oppervlakte">oppervlakte (m²)</option>
                    <option value="lengte">lengte (m¹)</option>
                    <option value="geen">geen</option>
                  </select>
                </label>
                <label className="list-afmeting">
                  <span>Telbaar (stuks)</span>
                  <input type="checkbox" checked={component.measure === 'count'} onChange={(event) => setComponent(component.label, { measure: event.target.checked ? 'count' : undefined })} />
                </label>
              </NameRow>
            </>
          )}
          <AddRow placeholder="Nieuw onderdeel" others={category.onderdelen.map((item) => item.label)} onAdd={(label) => { setCategory(category.name, { onderdelen: [...category.onderdelen, { name: label, label, afmeting: 'oppervlakte', eigenschappen: [], gebreken: [] }] }); setComponentName(label) }} />
          {component && (
            <>
              <div className="choice-sub">Gebreken van {component.label}</div>
              <StringListEditor
                items={component.gebreken}
                multiline
                placeholder="Nieuw gebrek (standaardtekst)"
                usageOf={(text) => countWhere((defect) => inComponent(defect) && defect.defect === text)}
                onChange={(gebreken) => setComponent(component.label, { gebreken })}
              />
            </>
          )}
        </section>
      )}

      {tab === 'eigenschappen' && category && (
        <section className="detail-card">
          {pickers(true)}
          {component ? (
            <>
              <div className="choice-sub">Eigenschappen van {component.label}</div>
              <StringListEditor
                items={component.eigenschappen}
                placeholder="Nieuwe eigenschap (bijv. Dubbelwandig)"
                usageOf={(tag) => countWhere((defect) => inComponent(defect) && (defect.tags ?? []).includes(tag))}
                onChange={(eigenschappen) => setComponent(component.label, { eigenschappen })}
              />
              <div className="field-note">Vrije eigenschappen kun je in het formulier altijd zelf typen. Hier staan alleen de voorstellen.</div>
            </>
          ) : <div className="field-note">Deze categorie heeft nog geen onderdelen.</div>}
        </section>
      )}

      {tab === 'materialen' && (
        <section className="detail-card">
          <AliasListEditor items={lists.materials} placeholder="Nieuw materiaal" usageOf={(name) => countWhere((defect) => defect.material === name)} onChange={(materials) => onChange({ ...lists, materials })} />
          <div className="choice-sub">Categorieën met materiaal en merk</div>
          <div className="chips">
            {lists.categories.map((item) => (
              <button type="button" key={item.name} className={`chip ${item.materialAndBrand ? 'selected' : ''}`} aria-pressed={item.materialAndBrand} onClick={() => setCategory(item.name, { materialAndBrand: !item.materialAndBrand })}>
                {item.materialAndBrand && <Icon name="check" size={14} />}{item.name}
              </button>
            ))}
          </div>
        </section>
      )}

      {tab === 'merken' && (
        <section className="detail-card">
          <AliasListEditor items={lists.brands} placeholder="Nieuw merk" usageOf={(name) => countWhere((defect) => defect.brand === name)} onChange={(brands) => onChange({ ...lists, brands })} />
          <div className="field-note">Aliassen zijn schrijfwijzen die spraakherkenning vaak maakt. Daarnaast worden kleine spelfouten automatisch herkend.</div>
        </section>
      )}

      {tab === 'acties' && (
        <section className="detail-card">
          <StringListEditor items={lists.actions} placeholder="Nieuwe actie" usageOf={(action) => countWhere((defect) => defect.action === action)} onChange={(actions) => onChange({ ...lists, actions })} />
        </section>
      )}

      {tab === 'daktypen' && (
        <section className="detail-card">
          <StringListEditor items={lists.roofTypes ?? ROOF_TYPES} placeholder="Nieuw daktype" usageOf={(type) => countProjects((project) => project.roofType.toLowerCase() === type.toLowerCase())} onChange={(roofTypes) => onChange({ ...lists, roofTypes })} />
          <div className="field-note">Dit zijn de keuzes bij Daktype in de projectgegevens. Spraak vult de passende optie in (bitumen, EPDM, PVC, TPO, pannen, leien, zink, groendak).</div>
        </section>
      )}

      <div className="lists-footer">
        <small>{unsynced ? 'Nog niet gesynchroniseerd met de server (zie Synchronisatie).' : custom ? 'Gedeeld met alle gebruikers.' : 'Standaardlijsten.'}</small>
        <button type="button" className="action-button secondary" disabled={!custom} onClick={() => { if (window.confirm('Alle lijsten terugzetten naar de standaardwaarden? Eigen wijzigingen gaan verloren. Bestaande gebreken blijven staan.')) onReset() }}>Terug naar standaard</button>
      </div>
    </div>
  )
}

/** Photo from the private bucket (signed url), or the photo that is still waiting to be uploaded */
function PhotoThumb({ defect }: { defect: Defect }) {
  const [url, setUrl] = useState<string | null>(defect.photo ?? null)
  useEffect(() => {
    if (defect.photo) { setUrl(defect.photo); return }
    if (!defect.photoPath) { setUrl(null); return }
    let active = true
    void db.signedPhotoUrl(defect.photoPath).then((next) => { if (active) setUrl(next) })
    return () => { active = false }
  }, [defect.photo, defect.photoPath])
  return url ? <img className="office-thumb" src={url} alt={`Foto ${defectTitle(defect)}`} /> : <span className="office-thumb empty"><Icon name="camera" size={16} /></span>
}

function MethodPicker({ inspection, onPick }: { inspection: Project; onPick: (screen: Screen) => void }) {
  const methods: { title: string; sub: string; icon: IconName; target: Screen; tone: string }[] = [
    { title: 'Vaste velden', sub: 'Snel registreren', icon: 'list', target: 'd-defect', tone: 'd-green' },
    { title: 'Spraak', sub: 'Vertel wat je ziet', icon: 'mic', target: 'e-record', tone: 'e-petrol' },
    { title: 'Foto', sub: 'AI-herkenning', icon: 'camera', target: 'f-camera', tone: 'f-yellow' },
  ]
  return (
    <div className="method-picker">
      <SectionTitle eyebrow={inspection.name} title="Hoe wil je inspecteren?" intro="De projectgegevens zijn al gekoppeld." />
      <div className="method-grid">
        {methods.map((method) => (
          <button key={method.title} className={`method-card ${method.tone}`} onClick={() => onPick(method.target)}>
            <span><Icon name={method.icon} size={26} /></span>
            <div><strong>{method.title}</strong><small>{method.sub}</small></div>
            <Icon name="chevron" size={19} />
          </button>
        ))}
      </div>
    </div>
  )
}

function IpadSidebar({
  screen,
  onNavigate,
  activeInspection,
  defects,
  user,
  location,
  onLocationChange,
}: {
  screen: Screen
  onNavigate: (screen: Screen) => void
  activeInspection?: Project
  defects: Defect[]
  user: Session
  location: LocationFields
  onLocationChange: (location: LocationFields) => void
}) {
  const scoped = activeInspection ? defects.filter((defect) => defect.projectId === activeInspection.id) : defects
  const recent = scoped.slice(0, 3)

  return (
    <aside className="ipad-sidebar">
      <button className="sidebar-brand" onClick={() => onNavigate('home')}>
        <MarkChip />
        <div><strong>RooFlow</strong><small>Schadenberg Dakwerken</small></div>
      </button>
      <div className="sidebar-project">
        <div className="eyebrow">{activeInspection ? 'Project' : 'Locatie'}</div>
        <LocationCard location={location} editable={!activeInspection} onChange={onLocationChange} />
        <div className="progress-head"><span>Gebreken</span><strong>{scoped.length}</strong></div>
      </div>
      <div className="sidebar-list-head"><span>Laatst toegevoegd</span><small>{scoped.length} totaal</small></div>
      <div className="sidebar-defects">
        {recent.length === 0 && <small className="sidebar-empty">Nog geen gebreken</small>}
        {recent.map((defect, index) => (
          <button key={defect.id} className="sidebar-defect" onClick={() => onNavigate('d-office')}>
            <span>{String(scoped.length - index).padStart(2, '0')}</span>
            <div><strong>{defectTitle(defect)}</strong><small>{defect.roofSection} · {fmtSize(defect)}</small></div>
            <Icon name="chevron" size={15} />
          </button>
        ))}
      </div>
      <button className={`sidebar-add ${screen === 'd-defect' ? 'active' : ''}`} onClick={() => onNavigate('d-defect')}>
        <Icon name="plus" size={20} /> Gebrek toevoegen
      </button>
      <div className="sidebar-user">
        <strong>{user.name}</strong>
        <small>{user.role} · Schadenberg Dakwerken</small>
      </div>
      <div className="sidebar-methods">
        <button className={screen.startsWith('e-') ? 'active' : ''} onClick={() => onNavigate('e-record')}><Icon name="mic" size={19} /> Spraak</button>
        <button className={screen.startsWith('f-') ? 'active' : ''} onClick={() => onNavigate('f-camera')}><Icon name="camera" size={19} /> Foto</button>
      </div>
    </aside>
  )
}

function App() {
  const [screen, setScreen] = useState<Screen>('home')
  const [deviceChoice, setDeviceChoice] = useState<ViewMode>(loadView)
  const setDeviceMode = (view: ViewMode) => {
    setDeviceChoice(view)
    try { localStorage.setItem(VIEW_KEY, view) } catch { /* ignore */ }
  }
  const [session, setSession] = useState<Session | null>(null)
  const [authReady, setAuthReady] = useState(!supabaseConfigured)
  const [isMobile, setIsMobile] = useState(() => typeof window !== 'undefined' && window.matchMedia(MOBILE_QUERY).matches)
  const deviceMode: ViewMode = isMobile ? 'phone' : deviceChoice
  const isOffice = session?.role === 'Kantoor'
  const [history, setHistory] = useState<Screen[]>([])
  const [toast, setToast] = useState('')
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null)
  const [projects, setProjects] = useState<Project[]>([])
  const [dataState, setDataState] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle')
  const [dataError, setDataError] = useState('')
  const [sync, setSync] = useState<db.SyncStatus>(db.getStatus())
  const [legacy, setLegacy] = useState<db.LegacyBundle | null>(null)
  const [uploading, setUploading] = useState(false)
  const [syncing, setSyncing] = useState(false)
  const [projectFilter, setProjectFilter] = useState<'all' | 'open'>('all')
  const [tried, setTried] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editBase, setEditBase] = useState('')
  const lastProjects = useRef<Project[] | null>(null)
  const lastDefects = useRef<Defect[] | null>(null)
  const wasOffline = useRef(false)
  const [projectDraft, setProjectDraft] = useState<ProjectDraft>(EMPTY_PROJECT_DRAFT)
  const [roofTypeCandidates, setRoofTypeCandidates] = useState<string[] | null>(null)
  const [appointments, setAppointments] = useState<Appointment[]>([])
  const [weekOffset, setWeekOffset] = useState(0)
  const [editor, setEditor] = useState<EditorInit | null>(null)
  const [voiceMode, setVoiceMode] = useState<'defect' | 'project'>('defect')
  const voiceModeRef = useRef<'defect' | 'project'>('defect')
  voiceModeRef.current = voiceMode
  const [lists, setLists] = useState<ListsData>(() => LISTS)
  const [listsCustom, setListsCustom] = useState(false)
  const [recognized, setRecognized] = useState<Recognition[]>([])
  // One recording with several defects: each one is checked, edited and removed on its own
  // What the parser was (not) sure about: confidence, candidates (chips) and the piece of text each defect came from
  type BatchItem = { id: string; draft: Draft; unknownType: string; recognized: Recognition[]; hints: Hints }
  const [batch, setBatch] = useState<BatchItem[]>([])
  // Start of an inspection from the home screen: which flow, which project, which roof section
  const [pick, setPick] = useState<{ target: Screen; projectId: string | null; section: string } | null>(null)
  const [startTarget, setStartTarget] = useState<Screen | null>(null)
  const [unknownType, setUnknownType] = useState('')
  const [looseLocation, setLooseLocation] = useState<LocationFields>(() => loadObject<LocationFields>(LOCATION_KEY, EMPTY_LOCATION))
  const [activeInspectionId, setActiveInspectionId] = useState<string | null>(null)
  const [defects, setDefects] = useState<Defect[]>([])
  const completedInspections = projects.filter((project) => project.completed).map((project) => project.id)
  const [safety, setSafety] = useState<Record<string, boolean>>({ Helm: false, Harnas: false, Ladder: false })
  const [draft, setDraft] = useState<Draft>(EMPTY_DRAFT)
  const [draftPhoto, setDraftPhoto] = useState<string | null>(null)
  // Camera preview: shown straight from the file (object URL), independent of the shrinking
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)
  const [previewFailed, setPreviewFailed] = useState(false)
  const [photoBusy, setPhotoBusy] = useState(false)
  const [photoInfo, setPhotoInfo] = useState('')
  const [transcript, setTranscript] = useState('')
  const [speechNote, setSpeechNote] = useState('')
  const [recording, setRecording] = useState(false)
  // true only when the browser really reports that it is listening (onstart): the button shows the difference
  const [listening, setListening] = useState(false)
  const [seconds, setSeconds] = useState(0)
  const timerRef = useRef<number | null>(null)
  const recognitionRef = useRef<any>(null) // eslint-disable-line @typescript-eslint/no-explicit-any
  const committedRef = useRef('')
  const sessionRef = useRef('')
  const isRecordingRef = useRef(false)

  const showToast = (message: string) => {
    setToast(message)
    window.setTimeout(() => setToast(''), 2800)
  }

  useEffect(() => {
    if (!supabase) return
    let active = true
    supabase.auth.getSession().then(({ data }) => {
      if (!active) return
      setSession(toSession(data.session?.user))
      setAuthReady(true)
    }).catch(() => {
      if (active) setAuthReady(true)
    })
    const { data: listener } = supabase.auth.onAuthStateChange((event, next) => {
      setSession(toSession(next?.user))
      if (event === 'SIGNED_OUT') {
        setHistory([])
        setScreen('home')
      }
    })
    return () => {
      active = false
      listener.subscription.unsubscribe()
    }
  }, [])

  useEffect(() => {
    const mq = window.matchMedia(MOBILE_QUERY)
    const onChange = () => setIsMobile(mq.matches)
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [])

  const refreshAgenda = async () => setAppointments(await getAppointments())

  // Everything below keeps the screens in step with the server (see src/lib/db.ts)
  useEffect(() => db.subscribeStatus(setSync), [])

  const loadAll = async () => {
    setDataState('loading')
    setDataError('')
    try {
      const [loadedProjects, loadedDefects, loadedAppointments, storedLists] = await Promise.all([db.listProjects(), db.listDefects(), getAppointments(), db.getLists()])
      lastProjects.current = loadedProjects
      lastDefects.current = loadedDefects
      setProjects(loadedProjects)
      setDefects(loadedDefects)
      setAppointments(loadedAppointments)
      const rawLists = storedLists ?? defaultLists()
      const nextLists = withCodes(rawLists)
      // A list from before the codes existed: the office saves it once with codes
      if (storedLists && isOffice && JSON.stringify(nextLists) !== JSON.stringify(storedLists)) void db.saveLists(nextLists)
      applyLists(nextLists)
      setLists(nextLists)
      setListsCustom(storedLists !== null)
      setDataState('ready')
    } catch (error) {
      setDataError(error instanceof Error ? error.message : 'Gegevens laden mislukt')
      setDataState('error')
    }
  }

  const refreshTable = async (table: db.Table) => {
    try {
      if (table === 'projects') { const next = await db.listProjects(); lastProjects.current = next; setProjects(next) }
      else if (table === 'defects') { const next = await db.listDefects(); lastDefects.current = next; setDefects(next) }
      else if (table === 'appointments') await refreshAgenda()
      else {
        const stored = await db.getLists()
        const next = stored ?? defaultLists()
        applyLists(next)
        setLists(next)
        setListsCustom(stored !== null)
      }
    } catch { /* offline: keep what is on screen */ }
  }

  const hadSession = useRef(false)
  useEffect(() => {
    if (!supabaseConfigured) return
    db.setOffice(isOffice)
    if (session) { hadSession.current = true; void loadAll() }
    else {
      // Only after an actual sign-out: at start the session is still being restored, and local data must not be touched
      if (hadSession.current) db.clearCache()
      lastProjects.current = null
      lastDefects.current = null
      setProjects([])
      setDefects([])
      setAppointments([])
      setLegacy(null)
      setDataState('idle')
    }
  }, [session?.id])

  // Changes made on screen go to the server (only what differs from the last known server state)
  useEffect(() => {
    if (dataState !== 'ready') return
    if (lastProjects.current && lastProjects.current !== projects) db.pushProjects(lastProjects.current, projects)
    lastProjects.current = projects
  }, [projects, dataState])

  useEffect(() => {
    if (dataState !== 'ready') return
    if (lastDefects.current && lastDefects.current !== defects) db.pushDefects(lastDefects.current, defects)
    lastDefects.current = defects
  }, [defects, dataState])

  // Realtime: office sees new defects without refreshing
  useEffect(() => {
    if (dataState !== 'ready') return
    const timers = new Map<db.Table, number>()
    const unsubscribe = db.subscribeChanges((table) => {
      window.clearTimeout(timers.get(table))
      timers.set(table, window.setTimeout(() => void refreshTable(table), 250))
    })
    return () => {
      unsubscribe()
      timers.forEach((timer) => window.clearTimeout(timer))
    }
  }, [dataState])

  // Back online with everything sent: fetch the server's version once
  useEffect(() => {
    if (!sync.online) wasOffline.current = true
    else if (wasOffline.current && sync.pending === 0 && dataState === 'ready') {
      wasOffline.current = false
      for (const table of ['projects', 'defects', 'appointments', 'lists'] as db.Table[]) void refreshTable(table)
    }
  }, [sync.online, sync.pending])

  // Old localStorage data: offer to upload it once
  // Items that only exist on this device are uploaded automatically (once per start); the button stays as a fallback
  const autoUploaded = useRef(false)
  useEffect(() => {
    if (dataState !== 'ready') return
    const bundle = readLegacyBundle()
    setLegacy(bundle)
    if (bundle && !autoUploaded.current && sync.online) {
      autoUploaded.current = true
      void uploadLocalData(bundle)
    }
  }, [dataState])

  // Rows that were found on this device only and have now been confirmed by the server
  useEffect(() => {
    const timer = window.setTimeout(() => {
      const count = db.takeSynced()
      if (count > 0) showToast(`${count} ${count === 1 ? 'item' : 'items'} gesynchroniseerd`)
    }, 800)
    return () => window.clearTimeout(timer)
  }, [sync])

  const uploadLocalData = async (bundle: db.LegacyBundle | null = legacy) => {
    if (!bundle) return
    setUploading(true)
    try {
      const result = await db.uploadLegacy(bundle)
      db.clearLegacy()
      setLegacy(null)
      await loadAll()
      showToast(`${result.projects + result.defects + result.appointments} items gesynchroniseerd (${result.projects} projecten, ${result.defects} gebreken, ${result.appointments} afspraken)`)
    } catch (error) {
      db.reportError(`Lokale gegevens uploaden mislukt: ${(error as { message?: string })?.message ?? 'geen verbinding'}. Je lokale gegevens zijn bewaard; probeer het opnieuw via de knop op het startscherm.`)
    } finally {
      setUploading(false)
    }
  }

  useEffect(() => {
    saveStored(LOCATION_KEY, looseLocation)
  }, [looseLocation])

  const resetDraft = () => {
    setUnknownType('')
    setRecognized([])
    setBatch([])
    setDraft({ ...EMPTY_DRAFT, roofSection: defaultSection() })
    setDraftPhoto(null)
    setPreviewUrl(null)
    setPreviewFailed(false)
    setTranscript('')
    setSpeechNote('')
    setSeconds(0)
  }

  // Roofers have no office view and no list management
  const allowed = (target: Screen): Screen => (isOffice ? target : target === 'd-office' ? 'd-inspection' : target === 'lists' ? 'home' : target)

  const openPicker = (target: Screen, resetHistory = false) => {
    setPick({ target, projectId: null, section: '' })
    setHistory((current) => (resetHistory ? ['home'] : [...current, screen]))
    setScreen('start-pick')
  }

  // Start a defect flow for a known project and roof section (the draft starts with that roof section)
  const beginFlow = (target: Screen, projectId: string, section: string) => {
    setActiveInspectionId(projectId)
    setUnknownType('')
    setRecognized([])
    setBatch([])
    setDraft({ ...EMPTY_DRAFT, roofSection: section })
    setDraftPhoto(null)
    setPreviewUrl(null)
    setPreviewFailed(false)
    setTranscript('')
    setSpeechNote('')
    setSeconds(0)
    setVoiceMode('defect')
    setPick(null)
    setStartTarget(null)
    setHistory((current) => [...current.filter((item) => !/^(start-pick|project-new|project-check|e-)/.test(item)), 'home'])
    setScreen(target)
  }

  const navigate = (requested: Screen, options: { skipFlowSetup?: boolean } = {}) => {
    const next = allowed(requested)
    const flowOf = (s: Screen) => (/^[def]-/.test(s) ? s[0] : 'x')
    const entry: Partial<Record<Screen, string>> = { 'd-defect': 'd', 'e-record': 'e', 'f-camera': 'f' }
    // Photo, voice and fixed fields always belong to a project and a roof section: choose them first
    if (!options.skipFlowSetup && entry[next] && flowOf(screen) !== entry[next] && !activeInspectionId) {
      openPicker(next)
      return
    }
    if (!options.skipFlowSetup && entry[next] && flowOf(screen) !== entry[next]) {
      resetDraft()
      if (next === 'e-record') setVoiceMode('defect')
    }
    setHistory((current) => [...current, screen])
    setScreen(next)
  }

  const replace = (next: Screen) => setScreen(next)

  // Unsaved input on the current screen (asked about before it is thrown away)
  const draftDirty = Boolean(draft.component || draft.defect || draft.size || draft.action || draft.note || draft.tags.length || draft.material || draft.brand || draftPhoto)
  const projectDirty = Object.values(projectDraft).some((value) => value.trim() !== '')
  const dirty =
    (['d-defect', 'e-check', 'f-confirm'].includes(screen) && (draftDirty || batch.length > 0)) ||
    (['project-new', 'project-check'].includes(screen) && projectDirty) ||
    (screen === 'defect-edit' && Boolean(editingId) && JSON.stringify(draft) !== editBase) ||
    (screen === 'f-camera' && Boolean(previewUrl || draftPhoto)) ||
    (['e-record', 'e-transcript'].includes(screen) && transcript.trim() !== '')
  const confirmDiscard = () => !dirty || window.confirm('Wijzigingen weggooien?')

  // The "‹" button uses the browser history, so it behaves exactly like the browser/swipe back
  const goBack = () => {
    if (history.length > 0) window.history.back()
    else setScreen('home')
  }

  const goHome = () => {
    if (!confirmDiscard()) return
    setHistory([])
    setScreen('home')
    cancelRecording()
  }

  const logout = () => {
    cancelRecording()
    void supabase?.auth.signOut()
    setSession(null)
    setHistory([])
    setScreen('home')
    setActiveInspectionId(null)
    resetDraft()
  }

  const goTab = (requested: Screen) => {
    if (!confirmDiscard()) return
    const target = allowed(requested)
    if (target === 'd-defect' && !activeInspectionId) {
      openPicker('d-defect', true)
      return
    }
    if (target === 'd-defect') resetDraft()
    if (target !== 'd-defect') setActiveInspectionId(null)
    setHistory(['home'])
    setScreen(target)
  }

  useEffect(() => {
    if (!isOffice && session && (screen === 'lists' || screen === 'd-office')) setScreen(screen === 'lists' ? 'home' : 'd-inspection')
  }, [screen, isOffice, session])

  // Defect types that roofers proposed (spoken, not in the lists): the office can add them later
  const suggestions = defects.filter((defect) => defect.suggestedType).map((defect) => ({ id: defect.id, category: defect.category, component: defect.component, text: defect.suggestedType as string }))
  const resolveSuggestion = (suggestion: { category: string; component: string; text: string }, add: boolean) => {
    if (!isOffice) return
    if (add && suggestion.component) {
      const label = suggestion.text.charAt(0).toUpperCase() + suggestion.text.slice(1)
      if (!defectOptions(suggestion.category, suggestion.component).some((option) => option.toLowerCase() === label.toLowerCase())) {
        changeLists({
          ...lists,
          categories: lists.categories.map((category) =>
            category.name !== suggestion.category ? category : { ...category, onderdelen: category.onderdelen.map((item) => (item.label === suggestion.component ? { ...item, gebreken: [...item.gebreken, label] } : item)) },
          ),
        })
      }
    }
    setDefects((current) => current.map((defect) => (defect.suggestedType === suggestion.text && defect.category === suggestion.category && defect.component === suggestion.component ? { ...defect, suggestedType: undefined } : defect)))
  }

  // ---- Browser history: every app screen is a history entry, back goes to the previous app screen ----
  const navRef = useRef({ screen, history, dirty, editorOpen: false })
  navRef.current = { screen, history, dirty, editorOpen: Boolean(editor) }
  const browserDepth = useRef(0) // depth of the browser entry we are on (0 = home)
  const ignorePops = useRef(0) // popstate events caused by our own history.go()

  useEffect(() => {
    // Entry "base" sits behind the home screen: going back there never leaves the app (we push home again)
    if (!(window as unknown as { __rooflowNav?: boolean }).__rooflowNav) {
      ;(window as unknown as { __rooflowNav?: boolean }).__rooflowNav = true
      window.history.replaceState({ rf: 'base' }, '')
      window.history.pushState({ rf: 0 }, '')
    }
    const onPop = (event: PopStateEvent) => {
      const target = (event.state as { rf?: number | 'base' } | null)?.rf
      if (ignorePops.current > 0) {
        ignorePops.current--
        browserDepth.current = typeof target === 'number' ? target : 0
        return
      }
      const now = navRef.current
      if (typeof target !== 'number') {
        // Back past the home screen: stay in the app
        window.history.pushState({ rf: 0 }, '')
        browserDepth.current = 0
        if (now.history.length > 0 || now.screen !== 'home') {
          setHistory([])
          setScreen('home')
        }
        return
      }
      const from = browserDepth.current
      if (target > from) {
        // Browser "forward" is not used
        ignorePops.current++
        window.history.go(from - target)
        return
      }
      if (now.editorOpen) {
        // An open dialog closes first, the screen stays
        setEditor(null)
        ignorePops.current++
        window.history.go(from - target)
        return
      }
      if (now.dirty && !window.confirm('Wijzigingen weggooien?')) {
        ignorePops.current++
        window.history.go(from - target)
        return
      }
      browserDepth.current = target
      setScreen(now.history[target] ?? 'home')
      setHistory(now.history.slice(0, target))
    }
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, [])

  // The app moved by itself (navigate, tabs, start flows): make the browser history follow
  useEffect(() => {
    const depth = history.length
    const current = browserDepth.current
    if (depth === current) return
    if (depth > current) {
      for (let step = current + 1; step <= depth; step++) window.history.pushState({ rf: step }, '')
      browserDepth.current = depth
    } else {
      ignorePops.current++
      browserDepth.current = depth
      window.history.go(depth - current)
    }
  }, [history.length])

  const finish = (message: string) => {
    if (activeInspectionId) {
      setProjects((current) => current.map((project) => (project.id === activeInspectionId ? { ...project, completed: true } : project)))
    }
    setActiveInspectionId(null)
    goHome()
    showToast(message)
  }

  const activeInspection = projects.find((project) => project.id === activeInspectionId)
  const speechContext = {
    projectName: activeInspection?.name ?? looseLocation.projectName,
    address: activeInspection?.address ?? looseLocation.address,
    city: activeInspection?.city ?? looseLocation.city,
    places: projects.flatMap((project) => [project.name, project.address, project.city]),
  }
  const sectionNames = activeInspection ? activeInspection.roofSections.map((section) => section.name) : null
  const location: LocationFields = activeInspection
    ? { projectName: activeInspection.name, client: activeInspection.client, address: activeInspection.address, city: activeInspection.city }
    : looseLocation
  // One roof section: preselect it. Several: the inspector chooses. Loose defects: free text, default "Dakvlak 1".
  function defaultSection() {
    if (!activeInspection) return 'Dakvlak 1'
    return activeInspection.roofSections.length === 1 ? activeInspection.roofSections[0].name : ''
  }
  const selectedProject = projects.find((project) => project.id === selectedProjectId)
  const projectLabel = (defect: Defect) => projects.find((project) => project.id === defect.projectId)?.name ?? (defect.location?.projectName || defect.projectName)

  const openProject = (id: string) => {
    setSelectedProjectId(id)
    setEditor(null)
    navigate('project-detail')
  }

  const beginInspection = (project: Project) => {
    setActiveInspectionId(project.id)
    navigate('planning-method')
  }

  const updateSections = (id: string, next: RoofSection[]) => {
    const previous = projects.find((project) => project.id === id)?.roofSections ?? []
    const renames: [string, string][] = []
    for (const section of next) {
      const before = previous.find((item) => item.id === section.id)
      if (before && before.name !== section.name) renames.push([before.name, section.name])
    }
    setProjects((current) => current.map((project) => (project.id === id ? { ...project, roofSections: next } : project)))
    if (renames.length) {
      setDefects((current) => current.map((defect) => {
        const rename = defect.projectId === id ? renames.find(([from]) => from === defect.roofSection) : undefined
        return rename ? { ...defect, roofSection: rename[1] } : defect
      }))
    }
  }

  const changeLists = (changed: ListsData) => {
    if (!isOffice) return
    // New categories, parts and defect texts get a fixed code; renamed ones keep theirs
    const next = withCodes(changed, LISTS)
    applyLists(next)
    setLists(next)
    setListsCustom(true)
    void db.saveLists(next)
  }

  const resetLists = () => {
    if (!isOffice) return
    void db.deleteLists()
    const next = defaultLists()
    applyLists(next)
    setLists(next)
    setListsCustom(false)
    showToast('Lijsten teruggezet naar standaard')
  }

  const addUnknownType = (target: Draft = draft, unknown = unknownType, apply: (next: Draft) => void = setDraft, done: () => void = () => setUnknownType('')) => {
    if (!target.component) {
      showToast('Kies eerst een onderdeel')
      return
    }
    const label = unknown.charAt(0).toUpperCase() + unknown.slice(1)
    const existing = defectOptions(target.category, target.component).find((option) => option.toLowerCase() === label.toLowerCase())
    if (!existing) {
      changeLists({
        ...lists,
        categories: lists.categories.map((category) =>
          category.name !== target.category ? category : { ...category, onderdelen: category.onderdelen.map((item) => (item.label === target.component ? { ...item, gebreken: [...item.gebreken, label] } : item)) },
        ),
      })
    }
    apply({ ...target, defect: existing ?? label })
    done()
  }

  // "Kies uit lijst": the word is not thrown away, it goes to the note.
  const dismissUnknownType = (target: Draft = draft, unknown = unknownType, apply: (next: Draft) => void = setDraft, done: () => void = () => setUnknownType('')) => {
    // Roofers cannot change the lists: the word is marked as a proposal for the office
    apply({ ...target, suggestedType: isOffice ? target.suggestedType : unknown, note: [target.note, `Genoemd gebrek: ${unknown}`].filter(Boolean).join('. ') })
    done()
  }

  // Reading and shrinking a photo: used by the camera screen and by the form, errors show in the error bar
  const readPhoto = async (file: File): Promise<string | null> => {
    const info = `type=${file.type || 'onbekend'}, ${Math.round(file.size / 1024)} kB`
    try {
      return await shrinkPhoto(file, 1600)
    } catch (error) {
      // Shrinking failed: keep the original file (it is uploaded as it is) and say why
      db.reportError(`Foto verkleinen mislukt (${error instanceof Error ? error.message : String(error)}), ${info}. Het originele bestand wordt gebruikt.`)
      try {
        return await fileToDataUrl(file)
      } catch (second) {
        db.reportError(`Foto kon niet worden gelezen (${second instanceof Error ? second.message : String(second)}), ${info}.`)
        return null
      }
    }
  }

  const attachPhoto = async (file: File | null) => {
    if (!file) return setDraftPhoto(null)
    const photo = await readPhoto(file)
    if (photo) setDraftPhoto(photo)
  }

  const fieldCtx: FieldCtx = { sections: sectionNames, unknownType, onAddUnknown: () => addUnknownType(), onDismissUnknown: () => dismissUnknownType(), isOffice, photo: draftPhoto, onPhoto: attachPhoto }

  const updateProject = (id: string, fields: ProjectFields) =>
    setProjects((current) => current.map((project) => (project.id === id ? { ...project, ...fields, name: fields.name || project.name } : project)))

  const newProject = () => {
    setStartTarget(null)
    setProjectDraft(EMPTY_PROJECT_DRAFT)
    navigate('project-new')
  }

  // Recording project details needs no project or roof section yet, so the "choose a project" step is skipped
  const startProjectVoice = () => {
    resetDraft()
    setVoiceMode('project')
    navigate('e-record', { skipFlowSetup: true })
  }

  const saveProject = () => {
    const project: Project = { id: newId(), ...draftToProjectFields(projectDraft), roofSections: [{ id: newId(), name: 'Dakvlak 1' }], inspectorName: session?.name ?? '', inspectorEmail: session?.email ?? '', createdAt: new Date().toISOString() }
    setProjects((current) => [project, ...current])
    setProjectDraft(EMPTY_PROJECT_DRAFT)
    setTranscript('')
    setSelectedProjectId(project.id)
    setVoiceMode('defect')
    if (startTarget) {
      // Back in the start flow: choose the roof section next, then on to the defects
      showToast('Project opgeslagen')
      setPick({ target: startTarget, projectId: project.id, section: project.roofSections[0].name })
      setStartTarget(null)
      setHistory((current) => current.filter((item) => !/^(start-pick|project-new|project-check|e-)/.test(item)))
      setScreen('start-pick')
      return
    }
    setHistory((current) => current.filter((item) => !/^(project-new|project-check|e-)/.test(item)))
    setScreen('project-detail')
    showToast('Project opgeslagen')
  }

  const saveAppt = async (appointment: Appointment) => {
    try {
      await saveAppointment(appointment)
      await refreshAgenda()
      const weeks = Math.round((startOfWeek(parseISODate(appointment.date)).getTime() - startOfWeek(new Date()).getTime()) / 604800000)
      setWeekOffset(weeks)
      setEditor(null)
      showToast('Afspraak opgeslagen')
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Afspraak opslaan mislukt')
    }
  }

  const removeAppt = async (id: string) => {
    try {
      await deleteAppointment(id)
      await refreshAgenda()
      setEditor(null)
      showToast('Afspraak verwijderd')
    } catch {
      showToast('Afspraak verwijderen mislukt')
    }
  }

  useEffect(() => {
    if (screen === 'e-loading') {
      const timeout = window.setTimeout(() => replace('e-transcript'), 1500)
      return () => window.clearTimeout(timeout)
    }
    if (screen === 'f-loading') {
      const timeout = window.setTimeout(() => replace('f-result'), 1300)
      return () => window.clearTimeout(timeout)
    }
  }, [screen])

  useEffect(
    () => () => {
      if (timerRef.current) window.clearInterval(timerRef.current)
    },
    [],
  )

  // Glues dictation together without repeated words (Chrome on Android repeats final results and the end of a restarted session)
  const joinText = (a: string, b: string) => mergeTranscript(a, b)
  // Raw alternatives of the recognizer (for the speech log); filled while recording
  const altLogRef = useRef<string[][]>([])
  const lastAltRef = useRef<string[][]>([])
  const flushAlternatives = () => {
    if (lastAltRef.current.length) altLogRef.current = [...altLogRef.current, ...lastAltRef.current].slice(-80)
    lastAltRef.current = []
  }

  const stopTimer = () => {
    if (timerRef.current) window.clearInterval(timerRef.current)
    timerRef.current = null
  }

  // Why and after how many seconds the last recording stopped (goes to the speech log)
  const stopInfoRef = useRef<{ reason: string; seconds: number }>({ reason: '', seconds: 0 })
  const recordingStartedRef = useRef(0)
  const noteStop = (reason: string) => { stopInfoRef.current = { reason, seconds: recordingStartedRef.current ? (Date.now() - recordingStartedRef.current) / 1000 : 0 } }
  const startWatchRef = useRef<number | null>(null)
  const restartTimerRef = useRef<number | null>(null)
  const failedStartsRef = useRef(0)
  const networkErrorsRef = useRef(0)
  const sessionStartedAtRef = useRef(0)
  const wakeLockRef = useRef<{ release: () => Promise<void> } | null>(null)
  const clearStartWatch = () => {
    if (startWatchRef.current) window.clearTimeout(startWatchRef.current)
    startWatchRef.current = null
    if (restartTimerRef.current) window.clearTimeout(restartTimerRef.current)
    restartTimerRef.current = null
  }
  // The screen must not lock while recording (iOS stops the microphone then)
  const holdScreen = async (on: boolean) => {
    try {
      if (on) wakeLockRef.current = await (navigator as unknown as { wakeLock?: { request: (type: 'screen') => Promise<{ release: () => Promise<void> }> } }).wakeLock?.request('screen') ?? null
      else { await wakeLockRef.current?.release(); wakeLockRef.current = null }
    } catch { /* not supported or refused: recording still works */ }
  }

  // Stops the recording after a problem and shows the real reason (error bar and note under the button)
  const failRecording = (message: string) => {
    noteStop(`fout: ${message.slice(0, 160)}`)
    // A recording that stopped by itself is logged too, with the text so far and the reason
    void db.logSpeech({ mode: voiceModeRef.current, raw: joinText(committedRef.current, sessionRef.current), alternatives: altLogRef.current, count: 0, email: session?.email ?? '', result: [], stopReason: stopInfoRef.current.reason, seconds: stopInfoRef.current.seconds })
    isRecordingRef.current = false
    clearStartWatch()
    void holdScreen(false)
    setRecording(false)
    setListening(false)
    stopTimer()
    setSpeechNote(message)
    db.reportError(message)
  }

  // The recording runs until the user taps stop: every session that ends by itself (Safari after a pause, Chrome after
  // about a minute, a short network hiccup) is restarted and its text is glued to what was said before. No length limit.
  const createRecognition = () => {
    const rec = new SpeechRec()
    rec.lang = 'nl-NL'
    // iOS Safari does not keep a continuous session open: one phrase per session, restarted in onend
    rec.continuous = !IS_IOS
    rec.interimResults = true
    // The recognizer's 5 best readings of each phrase: we take the one with the most terms from our lists
    rec.maxAlternatives = 5
    rec.onaudiostart = () => clearStartWatch()
    rec.onstart = () => {
      clearStartWatch()
      sessionStartedAtRef.current = Date.now()
      if (isRecordingRef.current) setListening(true)
    }
    rec.onresult = (e: any) => { // eslint-disable-line @typescript-eslint/no-explicit-any
      if (!isRecordingRef.current) return
      failedStartsRef.current = 0
      networkErrorsRef.current = 0
      let text = ''
      const seen: string[][] = []
      for (let i = 0; i < e.results.length; i++) {
        const alternatives: string[] = []
        for (let j = 0; j < e.results[i].length; j++) alternatives.push(String(e.results[i][j].transcript))
        seen.push(alternatives)
        const best = alternatives.reduce((top, candidate, index) => (index === 0 || termScore(candidate) > termScore(top) ? candidate : top), alternatives[0] ?? '')
        text = mergeTranscript(text, best)
      }
      lastAltRef.current = seen
      sessionRef.current = text.trim()
      setTranscript(joinText(committedRef.current, sessionRef.current))
    }
    rec.onerror = (e: any) => { // eslint-disable-line @typescript-eslint/no-explicit-any
      // "no-speech" and "aborted" are normal when a session ends by itself; onend starts the next one
      if (e.error === 'no-speech' || e.error === 'aborted') return
      // A network hiccup is not the end of the recording: onend restarts it (give up after 5 in a row)
      if (e.error === 'network' && ++networkErrorsRef.current <= 5) return
      failRecording(speechErrorText(String(e.error), e.message))
    }
    rec.onend = () => {
      if (!isRecordingRef.current) return
      // Keep what was said and restart.
      flushAlternatives()
      committedRef.current = joinText(committedRef.current, sessionRef.current)
      sessionRef.current = ''
      setListening(false)
      const started = sessionStartedAtRef.current > 0
      const lasted = started ? Date.now() - sessionStartedAtRef.current : 0
      sessionStartedAtRef.current = 0
      // Sessions that never start (no permission, no microphone) are reported after a few tries; a session that did start is
      // restarted for as long as the user wants, a little slower when it keeps ending at once.
      failedStartsRef.current = started ? 0 : failedStartsRef.current + 1
      if (failedStartsRef.current >= 6) {
        failRecording('Spraakherkenning start niet. Controleer de microfoontoestemming en Dicteren/Siri (Instellingen) of typ de tekst in het veld hieronder.')
        return
      }
      const delay = started ? (lasted < 1500 ? 400 : 60) : 500 * failedStartsRef.current
      restartTimerRef.current = window.setTimeout(() => {
        restartTimerRef.current = null
        if (!isRecordingRef.current) return
        try {
          rec.start()
        } catch {
          try {
            recognitionRef.current = createRecognition()
            recognitionRef.current.start()
          } catch (err) {
            failRecording(`Spraakherkenning kon niet opnieuw starten: ${String(err)}`)
          }
        }
      }, delay)
    }
    return rec
  }

  const cancelRecording = () => {
    if (isRecordingRef.current) noteStop('scherm verlaten')
    isRecordingRef.current = false
    clearStartWatch()
    void holdScreen(false)
    setRecording(false)
    setListening(false)
    stopTimer()
    try { recognitionRef.current?.abort() } catch { /* ignore */ }
  }

  // Everything up to rec.start() runs synchronously inside the tap (iOS only allows starting from a user gesture)
  const toggleRecording = () => {
    if (!SpeechRec) {
      const message = 'Spraakherkenning wordt door deze browser niet ondersteund. Gebruik Safari of Chrome, of typ de tekst hieronder.'
      setSpeechNote(message)
      db.reportError(message)
      return
    }
    if (isRecordingRef.current) {
      noteStop('gebruiker')
      flushAlternatives()
      const text = joinText(committedRef.current, sessionRef.current)
      isRecordingRef.current = false
      clearStartWatch()
      void holdScreen(false)
      setRecording(false)
      setListening(false)
      stopTimer()
      try { recognitionRef.current?.stop() } catch { /* ignore */ }
      setTranscript(text)
      if (text) {
        setSpeechNote('')
        navigate('e-transcript')
      } else {
        setSpeechNote((note) => note || 'Geen tekst herkend. Tik opnieuw op de microfoon of typ hieronder.')
      }
      return
    }
    setSpeechNote('')
    db.clearError()
    committedRef.current = transcript.trim()
    sessionRef.current = ''
    altLogRef.current = []
    lastAltRef.current = []
    recordingStartedRef.current = Date.now()
    stopInfoRef.current = { reason: '', seconds: 0 }
    failedStartsRef.current = 0
    networkErrorsRef.current = 0
    sessionStartedAtRef.current = 0
    isRecordingRef.current = true
    void holdScreen(true)
    try {
      recognitionRef.current = createRecognition()
      recognitionRef.current.start()
    } catch (err) {
      failRecording(`Spraakherkenning kon niet starten: ${err instanceof Error ? err.message : String(err)}`)
      return
    }
    setSeconds(0)
    setRecording(true)
    setListening(false)
    timerRef.current = window.setInterval(() => setSeconds((value) => value + 0.1), 100)
    // No "start" event within a few seconds: the browser did not open the microphone (permission prompt hidden, blocked, ...)
    clearStartWatch()
    startWatchRef.current = window.setTimeout(() => {
      if (isRecordingRef.current) failRecording('Spraakherkenning is niet gestart: de microfoon werd niet geopend. Sta toegang tot de microfoon en spraakherkenning toe (Instellingen › Safari) of typ de tekst hieronder.')
    }, 15000)
  }

  useEffect(() => {
    if (screen !== 'e-record' && isRecordingRef.current) cancelRecording()
    if (screen !== 'e-record' && /^Spraakherkenning/.test(db.getStatus().error)) db.clearError()
  }, [screen])

  // Taking (or retaking) a photo: the preview shows straight from the file, the shrinking happens afterwards
  const onPhotoChosen = async (file: File) => {
    setPhotoInfo(`type=${file.type || 'onbekend'}, ${Math.round(file.size / 1024)} kB`)
    setPreviewFailed(false)
    setPreviewUrl(URL.createObjectURL(file)) // the previous URL is revoked by the effect below
    setDraftPhoto(null)
    setPhotoBusy(true)
    const photo = await readPhoto(file)
    setPhotoBusy(false)
    if (photo) setDraftPhoto(photo)
  }

  useEffect(() => {
    if (!previewUrl) return
    return () => URL.revokeObjectURL(previewUrl)
  }, [previewUrl])

  useEffect(() => {
    if (screen !== 'f-camera') setPreviewUrl(null)
  }, [screen])

  const useCapturedPhoto = () => {
    setDraft((current) => ({ ...AI_SUGGESTION, tags: [], roofSection: current.roofSection || defaultSection() }))
    setUnknownType('')
    navigate('f-loading')
  }

  const draftValid = missingKeys(draft).length === 0
  // Inspections that are not finished: they have defects and not all of them are final
  const openProjects = projects.filter((project) => {
    const own = defects.filter((defect) => defect.projectId === project.id)
    return own.length > 0 && own.some((defect) => defect.status !== 'Definitief')
  })

  const buildDefect = (draft: Draft, source: Defect['source'], photo?: string | null): Defect => {
    // A counted part without a measure keeps no size at all (no "0 × 0")
    const noMeasure = draft.component !== '' && isCountable(draft.category, draft.component) && !(parseNum(draft.size) > 0)
    const draftKind = noMeasure ? 'geen' : draft.component ? afmetingOf(draft.category, draft.component) : 'oppervlakte'
    return {
      id: newId(),
      createdBy: session?.id,
      projectId: activeInspection?.id ?? null,
      projectName: activeInspection?.name ?? (looseLocation.projectName || 'Geen project'),
      location,
      roofSection: canonicalSection(draft.roofSection, sectionNames),
      category: draft.category,
      component: draft.component,
      defect: draft.defect.trim(),
      action: draft.action,
      size: draftKind === 'geen' ? 0 : parseNum(draft.size),
      width: draftKind === 'lxb' ? parseNum(draft.width) : undefined,
      unit: draftKind === 'geen' ? '' : draft.unit,
      material: draft.material,
      brand: draft.brand,
      tags: draft.tags,
      count: parseInt(draft.count, 10) > 0 ? parseInt(draft.count, 10) : null,
      ...codesFor(draft.category, draft.component, draft.defect.trim()),
      note: draft.note.trim(),
      status: 'Te controleren',
      suggestedType: draft.suggestedType || undefined,
      photo: photo ?? undefined,
      source,
      createdAt: new Date().toISOString(),
    }
  }

  const draftIsValid = (draft: Draft) => missingKeys(draft).length === 0

  const ensureSection = (name: string) => {
    if (activeInspection && !activeInspection.roofSections.some((section) => section.name === canonicalSection(name, sectionNames))) {
      updateSections(activeInspection.id, [...activeInspection.roofSections, { id: newId(), name: canonicalSection(name, sectionNames) }])
    }
  }

  const saveBatch = () => {
    if (!batch.length || !batch.every((item) => draftIsValid(item.draft))) return
    const created = batch.map((item) => buildDefect(item.draft, 'spraak'))
    for (const name of new Set(created.map((item) => item.roofSection))) ensureSection(name)
    setDefects((current) => [...created, ...current])
    resetDraft()
    navigate('d-office')
    showToast(`${created.length} gebreken opgeslagen`)
  }

  // Fills the check screen from the transcript (also used by "Opnieuw herkennen" after the text was changed by hand)
  const [singleHints, setSingleHints] = useState<Hints>(NO_HINTS)
  const fillFromTranscript = (text: string, toCheck: boolean) => {
    const multi = parseSpeechMulti(text, sectionNames, speechContext)
    // What did this device make of it? (office reads the log; see supabase/speech-logs.sql)
    void db.logSpeech({ mode: 'defect', raw: text, alternatives: altLogRef.current, count: multi.items.length, email: session?.email ?? '', stopReason: stopInfoRef.current.reason, seconds: stopInfoRef.current.seconds, result: multi.items.map((item) => ({ onderdeel: item.component, gebrek: item.defect || item.unknownType, actie: item.action, aantal: item.count, maat: item.size ? `${item.size}${item.width ? ` x ${item.width}` : ''} ${item.unit}` : '', dakvlak: item.roofSection, zekerheid: item.confidence })) })
    const toDraft = (parsed: ParsedSpeech): BatchItem => {
      const { unknownType: unknown, recognized: spokenNames, named: _named, confidence, candidates, source, ...fields } = parsed
      return { id: newId(), unknownType: unknown, recognized: spokenNames, hints: { confidence, candidates, source }, draft: { ...fields, roofSection: fields.roofSection || defaultSection() } }
    }
    if (multi.items.length > 1) {
      setBatch(multi.items.map(toDraft))
      setUnknownType('')
      setRecognized([])
    } else {
      const single = toDraft(multi.items[0] ?? parseSpeech('', sectionNames, { strict: true }))
      setBatch([])
      setUnknownType(single.unknownType)
      setRecognized(single.recognized)
      setSingleHints(single.hints)
      setDraft(single.draft)
    }
    if (toCheck) navigate('e-check')
  }

  // Office only: soft delete of the project (deleted_at on project, roof sections and defects; appointments are really removed)
  const deleteProjectWithConfirm = (project: Project) => {
    if (!isOffice) return
    const own = defects.filter((defect) => defect.projectId === project.id).length
    const planned = appointments.filter((appointment) => appointment.projectId === project.id).length
    const message = `Project "${project.name}" verwijderen?\n\nDit verbergt het project, ${project.roofSections.length} ${project.roofSections.length === 1 ? 'dakvlak' : 'dakvlakken'} en ${own} ${own === 1 ? 'gebrek' : 'gebreken'} voor iedereen` + (planned ? ` en wist ${planned} ${planned === 1 ? 'afspraak' : 'afspraken'}` : '') + '.\n\nDit kan niet ongedaan worden gemaakt.'
    if (!window.confirm(message)) return
    // The sync layer turns this into deleted_at on the project, its roof sections and defects (db.deleteProject) and removes the appointments
    setProjects((current) => current.filter((item) => item.id !== project.id))
    setDefects((current) => current.filter((item) => item.projectId !== project.id))
    setAppointments((current) => current.filter((item) => item.projectId !== project.id))
    if (activeInspectionId === project.id) setActiveInspectionId(null)
    setSelectedProjectId(null)
    showToast('Project verwijderd')
    const previous = history[history.length - 1] ?? 'projects'
    setHistory(history.slice(0, -1))
    setScreen(previous === 'project-detail' ? 'projects' : previous)
  }

  // ---- Open, change and delete a saved defect (project screen and defect list) ----
  const editing = editingId ? defects.find((item) => item.id === editingId) : undefined
  const editProject = editing ? projects.find((item) => item.id === editing.projectId) : undefined
  const editSections = editProject ? editProject.roofSections.map((section) => section.name) : null
  const defectToDraft = (defect: Defect): Draft => ({
    category: defect.category,
    roofSection: defect.roofSection,
    component: defect.component,
    defect: defect.defect,
    action: defect.action,
    size: defect.size > 0 ? fmtNum(defect.size) : '',
    width: defect.width != null && defect.width > 0 ? fmtNum(defect.width) : '',
    unit: defect.unit,
    material: defect.material,
    brand: defect.brand,
    tags: [...(defect.tags ?? [])],
    count: defect.count ? String(defect.count) : '',
    note: defect.note,
    suggestedType: defect.suggestedType ?? '',
  })
  // Office may delete everything; a roofer only his own defects and the ones that are not final yet
  const canDeleteDefect = (defect: Defect) => isOffice || defect.status !== 'Definitief' || (Boolean(defect.createdBy) && defect.createdBy === session?.id)
  const openDefect = (defect: Defect) => {
    const next = defectToDraft(defect)
    setEditingId(defect.id)
    setDraft(next)
    setEditBase(JSON.stringify(next))
    setTried(false)
    navigate('defect-edit')
  }
  // Back to the screen before without the "discard changes?" question (the changes were just saved or the defect is gone)
  const leaveEdit = () => {
    setEditBase(JSON.stringify(draft))
    setEditingId(null)
    const previous = history[history.length - 1] ?? 'home'
    setHistory(history.slice(0, -1))
    setScreen(previous)
  }
  const saveEdit = () => {
    if (!editing || missingKeys(draft).length) return
    const built = buildDefect(draft, editing.source, null)
    const updated: Defect = {
      ...editing,
      ...built,
      id: editing.id,
      createdAt: editing.createdAt,
      createdBy: editing.createdBy,
      projectId: editing.projectId,
      projectName: editing.projectName,
      location: editing.location,
      status: editing.status,
      source: editing.source,
      photo: editing.photo,
      photoPath: editing.photoPath,
      roofSection: canonicalSection(draft.roofSection, editSections),
    }
    if (editProject && !editProject.roofSections.some((section) => section.name === updated.roofSection)) {
      updateSections(editProject.id, [...editProject.roofSections, { id: newId(), name: updated.roofSection }])
    }
    setDefects((current) => current.map((item) => (item.id === editing.id ? updated : item)))
    showToast('Gebrek gewijzigd')
    leaveEdit()
  }
  const deleteEditing = () => {
    if (!editing || !canDeleteDefect(editing)) return
    if (!window.confirm(`Gebrek verwijderen?\n\n${defectTitle(editing)}${editing.defect && editing.component ? ` – ${editing.defect}` : ''}\n\nDit kan niet ongedaan worden gemaakt.`)) return
    // Soft delete: the row gets deleted_at (db.deleteDefect), the app hides it and the inspection's bijgewerkt_op moves along
    setDefects((current) => current.filter((item) => item.id !== editing.id))
    showToast('Gebrek verwijderd')
    leaveEdit()
  }

  const saveDefect = (source: Defect['source']) => {
    const defect = buildDefect(draft, source, draftPhoto)
    if (activeInspection && !activeInspection.roofSections.some((section) => section.name === defect.roofSection)) {
      updateSections(activeInspection.id, [...activeInspection.roofSections, { id: newId(), name: defect.roofSection }])
    }
    setDefects((current) => [defect, ...current])
    resetDraft()
    navigate('d-office')
    showToast('Gebrek opgeslagen')
  }

  const cycleStatus = (id: string) => {
    setDefects((current) =>
      current.map((defect) =>
        defect.id === id ? { ...defect, status: STATUS_ORDER[(STATUS_ORDER.indexOf(defect.status) + 1) % STATUS_ORDER.length] } : defect,
      ),
    )
  }

  const exportBaudex = () => {
    const payload = {
      system: 'RooFlow',
      exportedAt: new Date().toISOString(),
      projects: projects.filter((project) => defects.some((defect) => defect.projectId === project.id)).map((project) => ({
        ...project,
        completed: completedInspections.includes(project.id),
      })),
      defects,
    }
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `rooflow-baudex-${new Date().toISOString().slice(0, 10)}.json`
    document.body.appendChild(link)
    link.click()
    link.remove()
    URL.revokeObjectURL(url)
    showToast('Export gedownload')
  }

  const titleByScreen: Partial<Record<Screen, string>> = {
    planning: 'Agenda',
    lists: 'Lijsten beheren',
    sync: 'Synchronisatie',
    projects: 'Mijn projecten',
    'start-pick': 'Project kiezen',
    'project-detail': 'Project',
    'project-new': 'Nieuw project',
    'project-check': 'Controle project',
    'planning-method': 'Start inspectie',
    'd-inspection': 'Vaste velden',
    'd-defect': 'Nieuw gebrek',
    'defect-edit': 'Gebrek bewerken',
    'd-office': 'Kantoorweergave',
    'e-record': 'Spraakopname',
    'e-loading': 'Spraakopname',
    'e-transcript': 'Transcriptie',
    'e-check': 'Controle',
    'f-camera': 'Foto maken',
    'f-loading': 'Foto analyseren',
    'f-result': 'AI-suggestie',
    'f-confirm': 'Controleren',
  }

  const todayCount = appointments.filter((appointment) => appointment.date === toISODate(new Date())).length

  const locationCard = (
    <div className="location-block">
      <div className="eyebrow">{activeInspection ? 'Project' : 'Locatie'}</div>
      <LocationCard location={location} editable={!activeInspection} onChange={setLooseLocation} />
    </div>
  )

  let content: ReactNode

  if (screen === 'home') {
    const tiles: { title: string; sub: string; icon: IconName; target: Screen; tone: string }[] = [
      { title: 'Vaste velden', sub: 'Snel registreren', icon: 'list', target: 'd-defect', tone: 'd-green' },
      { title: 'Spraak', sub: 'Vertel wat je ziet', icon: 'mic', target: 'e-record', tone: 'e-petrol' },
      { title: 'Foto', sub: 'Camera + suggestie', icon: 'camera', target: 'f-camera', tone: 'f-yellow' },
    ]
    content = (
      <div className="home-screen">
        <div className="brand-row">
          <MarkChip />
          <div>
            <div className="brand-name">RooFlow</div>
            <div className="brand-sub">Schadenberg Dakwerken</div>
          </div>
          <DeviceToggle value={deviceMode} onChange={setDeviceMode} />
          <span className="role-badge">{session?.role}</span>
          {isOffice && <button className="icon-button settings-button" onClick={() => navigate('lists')} aria-label="Lijsten beheren"><Icon name="settings" size={20} /></button>}
          <button className="icon-button logout-button" onClick={logout} aria-label="Uitloggen"><Icon name="logout" size={20} /></button>
        </div>
        <div className="home-heading">
          <div className="eyebrow">Prototype oplossingen</div>
          <div className="hero-title">Goedemorgen,<br />{session?.firstName}</div>
          <div className="page-intro">Hoe wil je vandaag inspecteren?</div>
        </div>
        <div className="tile-grid">
          {tiles.map((tile) => (
            <button key={tile.title} className={`solution-tile ${tile.tone}`} onClick={() => { setActiveInspectionId(null); openPicker(tile.target) }}>
              <div className="tile-top">
                <span className="tile-arrow"><Icon name="chevron" size={18} /></span>
              </div>
              <div className="tile-icon"><Icon name={tile.icon} size={27} /></div>
              <div className="tile-title">{tile.title}</div>
              <div className="tile-sub">{tile.sub}</div>
            </button>
          ))}
        </div>
        <button className="today-card" onClick={() => { setWeekOffset(0); navigate('planning') }}>
          <div className="today-icon"><Icon name="building" size={22} /></div>
          <div>
            <div className="small-label">Vandaag</div>
            <div className="today-title">{todayCount ? `${todayCount} ${todayCount === 1 ? 'afspraak' : 'afspraken'}` : 'Geen afspraken'} · Agenda</div>
          </div>
          <Icon name="chevron" size={18} />
        </button>
        <button className="today-card" onClick={() => { setActiveInspectionId(null); setProjectFilter('all'); navigate('projects') }}>
          <div className="today-icon"><Icon name="roof" size={22} /></div>
          <div>
            <div className="small-label">{isOffice ? 'Projecten' : 'Mijn projecten'}</div>
            <div className="today-title">{projects.length} {projects.length === 1 ? 'project' : 'projecten'}</div>
          </div>
          <Icon name="chevron" size={18} />
        </button>
        <button className="today-card open-inspections" onClick={() => { setActiveInspectionId(null); setProjectFilter('open'); navigate('projects') }}>
          <div className="today-icon"><Icon name="clock" size={22} /></div>
          <div>
            <div className="small-label">Lopende inspecties</div>
            <div className="today-title">{openProjects.length} {openProjects.length === 1 ? 'inspectie' : 'inspecties'} nog niet afgerond</div>
          </div>
          <Icon name="chevron" size={18} />
        </button>
        {isOffice && (
          <button className="today-card" onClick={() => { setActiveInspectionId(null); navigate('d-office') }}>
            <div className="today-icon"><Icon name="list" size={22} /></div>
            <div>
              <div className="small-label">Kantoorweergave</div>
              <div className="today-title">{defects.length} {defects.length === 1 ? 'gebrek' : 'gebreken'} opgeslagen</div>
            </div>
            <Icon name="chevron" size={18} />
          </button>
        )}
        {legacy && (
          <div className="legacy-card">
            <strong>Lokale gegevens gevonden</strong>
            <span>Op dit apparaat staan nog gegevens van vóór de server ({legacy.projects.length} projecten, {legacy.defects.length} gebreken). Upload ze eenmalig, daarna worden ze lokaal gewist.</span>
            <Button onClick={() => void uploadLocalData()} disabled={uploading || !sync.online}>{uploading ? 'Bezig met uploaden…' : 'Lokale gegevens uploaden naar server'}</Button>
          </div>
        )}
        <Footer />
      </div>
    )
  } else if (screen === 'planning') {
    content = (
      <AgendaView
        compact={deviceMode === 'phone'}
        appointments={appointments}
        projects={projects}
        completed={completedInspections}
        weekOffset={weekOffset}
        onWeek={setWeekOffset}
        onNewProject={newProject}
        onOpenProject={openProject}
        onEditAppointment={(appointment) => setEditor({ id: appointment.id, projectId: appointment.projectId, date: appointment.date, time: appointment.time })}
        onNewAppointment={(date) => setEditor({ projectId: projects[0]?.id ?? '', date, time: '09:00' })}
      />
    )
  } else if (screen === 'project-detail') {
    content = selectedProject ? (
      <div className="screen-content project-screen">
        <ProjectDetail
          key={selectedProject.id}
          project={selectedProject}
          defects={defects.filter((defect) => defect.projectId === selectedProject.id)}
          safety={safety}
          onToggleSafety={(item) => setSafety((current) => ({ ...current, [item]: !current[item] }))}
          onUpdate={updateProject}
          onSections={updateSections}
          onPlan={() => setEditor({ projectId: selectedProject.id, date: toISODate(new Date()), time: '09:00' })}
          onStart={() => beginInspection(selectedProject)}
          onOpenDefect={openDefect}
          onDelete={isOffice ? () => deleteProjectWithConfirm(selectedProject) : undefined}
        />
      </div>
    ) : (
      <div className="screen-content"><div className="office-empty">Project niet gevonden.</div></div>
    )
  } else if (screen === 'project-new') {
    content = (
      <div className="screen-content project-screen">
        <SectionTitle eyebrow="Planning" title="Nieuw project" intro="Vul de gegevens in of spreek ze in." />
        <Button variant="secondary" icon="mic" onClick={startProjectVoice}>Spreek in</Button>
        <ProjectForm draft={projectDraft} onChange={setProjectDraft} />
        {!projectDraft.name.trim() && <div className="required-note">Vul een projectnaam in.</div>}
        <Button disabled={!projectDraft.name.trim()} onClick={saveProject}>Opslaan</Button>
      </div>
    )
  } else if (screen === 'project-check') {
    content = (
      <div className="screen-content project-screen">
        <SectionTitle eyebrow="Controle" title="Klopt dit zo?" intro="Pas de herkende velden aan als dat nodig is." />
        <ProjectForm draft={projectDraft} onChange={setProjectDraft} roofTypeCandidates={roofTypeCandidates} />
        {!projectDraft.name.trim() && <div className="required-note">Vul een projectnaam in.</div>}
        <Button icon="check" disabled={!projectDraft.name.trim()} onClick={saveProject}>Bevestig</Button>
        <Button variant="secondary" onClick={startProjectVoice}>Opnieuw inspreken</Button>
      </div>
    )
  } else if (screen === 'sync') {
    content = (
      <div className="screen-content sync-screen">
        <SectionTitle eyebrow="Instellingen" title="Synchronisatie" intro="Wijzigingen worden naar de server gestuurd. Wat niet lukt blijft hier staan en gaat nooit verloren." />
        <section className="detail-card sync-summary">
          <div><span>Verbinding</span><strong>{sync.online ? 'Online' : 'Offline'}</strong></div>
          <div><span>In de wachtrij</span><strong>{sync.pending}</strong></div>
          <div><span>Mislukt</span><strong>{sync.items.filter((item) => item.error).length}</strong></div>
        </section>
        {isOffice && db.getSpeechLogError() && <div className="login-error" role="alert">Spraaklog niet opgeslagen: {db.getSpeechLogError()} (draai supabase/speech-logs.sql)</div>}
        {sync.items.length === 0 ? (
          <div className="office-empty">Alles is gesynchroniseerd.</div>
        ) : (
          <ul className="sync-list">
            {sync.items.map((item) => (
              <li key={item.key} className={item.error ? 'is-failed' : ''}>
                <strong>{item.label}</strong>
                <small>{item.error ? `Laatste fout (${item.attempts}×): ${item.error}` : 'Wacht op verzending'}</small>
              </li>
            ))}
          </ul>
        )}
        <Button icon="send" disabled={syncing} onClick={async () => {
          setSyncing(true)
          const left = await db.syncNow()
          setSyncing(false)
          showToast(left === 0 ? 'Alles gesynchroniseerd' : `${left} ${left === 1 ? 'wijziging' : 'wijzigingen'} nog niet gesynchroniseerd`)
        }}>{syncing ? 'Bezig…' : 'Nu synchroniseren'}</Button>
        <Footer />
      </div>
    )
  } else if (screen === 'lists' && !isOffice) {
    content = <div className="screen-content"><SectionTitle title="Geen toegang" intro="Lijsten beheren is alleen voor kantoor." /></div>
  } else if (screen === 'd-office' && !isOffice) {
    content = <div className="screen-content"><SectionTitle title="Geen toegang" intro="De kantoorweergave is alleen voor kantoor." /></div>
  } else if (screen === 'projects') {
    content = (
      <div className="screen-content">
        <SectionTitle eyebrow="Projecten" title={projectFilter === 'open' ? 'Lopende inspecties' : isOffice ? 'Projecten' : 'Mijn projecten'} intro={projectFilter === 'open' ? `${openProjects.length} nog niet afgerond (niet alle gebreken definitief)` : `${projects.length} ${projects.length === 1 ? 'project' : 'projecten'}`} />
        <div className="filter-chips" role="tablist">
          <button type="button" role="tab" aria-selected={projectFilter === 'all'} className={`chip ${projectFilter === 'all' ? 'selected' : ''}`} onClick={() => setProjectFilter('all')}>Alle ({projects.length})</button>
          <button type="button" role="tab" aria-selected={projectFilter === 'open'} className={`chip ${projectFilter === 'open' ? 'selected' : ''}`} onClick={() => setProjectFilter('open')}>Niet afgerond ({openProjects.length})</button>
        </div>
        <button className="action-button primary agenda-new" onClick={newProject}>+ Nieuw project</button>
        {(projectFilter === 'open' ? openProjects : projects).length === 0 && <div className="office-empty">{projectFilter === 'open' ? 'Geen lopende inspecties.' : 'Nog geen projecten. Maak er een met “+ Nieuw project”.'}</div>}
        <div className="project-list">
          {(projectFilter === 'open' ? openProjects : projects).map((project) => (
            <button key={project.id} className="project-card" onClick={() => openProject(project.id)}>
              <div>
                <strong>{project.name}</strong>
                <small>{[project.client, [project.address, project.city].filter(Boolean).join(', ')].filter(Boolean).join(' · ') || 'Geen adres'}</small>
                <span>{[project.roofType, project.area != null ? `${String(project.area).replace('.', ',')} m²` : ''].filter(Boolean).join(' · ')}</span>
              </div>
              <Icon name="chevron" size={17} />
            </button>
          ))}
        </div>
      </div>
    )
  } else if (screen === 'lists') {
    content = (
      <div className="screen-content lists-screen">
        <SectionTitle eyebrow="Instellingen" title="Lijsten beheren" intro="Pas de keuzelijsten aan. Ze worden gebruikt in de formulieren en bij spraakherkenning." />
        <ListsManager lists={lists} defects={defects} projects={projects} custom={listsCustom} unsynced={sync.items.some((item) => item.table === 'lists')} onChange={changeLists} onReset={resetLists} suggestions={suggestions} onSuggestion={resolveSuggestion} />
        <Footer />
      </div>
    )
  } else if (screen === 'start-pick') {
    const target = pick?.target ?? 'f-camera'
    const flowLabel = target === 'f-camera' ? 'Foto' : target === 'e-record' ? 'Spraak' : 'Vaste velden'
    const chosen = projects.find((project) => project.id === pick?.projectId)
    const recent = [...projects].sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    content = (
      <div className="screen-content">
        <SectionTitle eyebrow={`${flowLabel} · stap ${chosen ? 2 : 1} van 2`} title={chosen ? 'Kies het dakvlak' : 'Kies een project'} intro={chosen ? chosen.name : 'Bij welk project hoort dit gebrek? Meest recente bovenaan.'} />
        {!chosen ? (
          <>
            <button className="action-button primary voice-new-project" onClick={() => { setProjectDraft(EMPTY_PROJECT_DRAFT); setStartTarget(target); startProjectVoice() }}>🎙 Nieuw project inspreken</button>
            <button className="action-button secondary agenda-new" onClick={() => { setProjectDraft(EMPTY_PROJECT_DRAFT); setStartTarget(target); navigate('project-new') }}>+ Nieuw project</button>
            {recent.length === 0 && <div className="office-empty">Nog geen projecten. Maak er een met “+ Nieuw project”.</div>}
            <div className="project-list">
              {recent.map((project) => (
                <button key={project.id} className="project-card" onClick={() => setPick({ target, projectId: project.id, section: project.roofSections.length === 1 ? project.roofSections[0].name : '' })}>
                  <div>
                    <strong>{project.name}</strong>
                    <small>{[project.client, [project.address, project.city].filter(Boolean).join(', ')].filter(Boolean).join(' · ') || 'Geen adres'}</small>
                  </div>
                  <Icon name="chevron" size={17} />
                </button>
              ))}
            </div>
          </>
        ) : (
          <>
            <ChipGroup options={chosen.roofSections.map((section) => section.name)} value={pick?.section ?? ''} onChange={(section) => setPick((current) => (current ? { ...current, section } : current))} />
            <Button variant="secondary" onClick={() => {
              const name = `Dakvlak ${chosen.roofSections.length + 1}`
              updateSections(chosen.id, [...chosen.roofSections, { id: newId(), name }])
              setPick((current) => (current ? { ...current, section: name } : current))
            }}>+ Dakvlak toevoegen</Button>
            <Button disabled={!pick?.section} onClick={() => beginFlow(target, chosen.id, pick?.section ?? '')}>Verder naar {flowLabel.toLowerCase()}</Button>
            <Button variant="secondary" onClick={() => setPick((current) => (current ? { ...current, projectId: null, section: '' } : current))}>Ander project</Button>
          </>
        )}
      </div>
    )
  } else if (screen === 'planning-method') {
    content = (
      <div className="screen-content method-screen">
        <MethodPicker
          inspection={(activeInspection ?? selectedProject ?? projects[0]) as Project}
          onPick={(target) => navigate(target === 'd-defect' && deviceMode === 'phone' ? 'd-inspection' : target)}
        />
      </div>
    )
  } else if (screen === 'd-inspection') {
    const scoped = activeInspection ? defects.filter((defect) => defect.projectId === activeInspection.id) : defects
    content = (
      <div className="screen-content">
        <SectionTitle eyebrow="Vaste velden" title={activeInspection?.name ?? (looseLocation.projectName || 'Losse gebreken')} intro={[location.address, location.city].filter(Boolean).join(', ') || 'Geen adres ingevuld'} />
        <div className="progress-card">
          <div className="progress-head"><span>Geregistreerde gebreken</span><strong>{scoped.length}</strong></div>
        </div>
        {groupDefects(scoped, projectLabel).map((group) => (
          <div className="defect-group" key={group.key}>
            <div className="defect-group-head">{group.section} <small>({group.items.length})</small></div>
            {group.items.map((defect, index) => (
              <div className="defect-row clickable" key={defect.id} role="button" tabIndex={0} onClick={() => openDefect(defect)} onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') openDefect(defect) }}>
                <div className="defect-number">{String(group.items.length - index).padStart(2, '0')}</div>
                <div><strong>{defectTitle(defect)}</strong><span>{defectSummary(defect)}</span></div>
                <span className="severity low">{defect.status}</span>
              </div>
            ))}
          </div>
        ))}
        <button className="add-defect-card" onClick={() => navigate('d-defect')}>
          <span><Icon name="plus" size={23} /></span>
          <div><strong>Gebrek toevoegen</strong><small>Registreer een nieuwe waarneming</small></div>
          <Icon name="chevron" size={19} />
        </button>
        {activeInspection && !completedInspections.includes(activeInspection.id) && <Button variant="secondary" onClick={() => finish('Inspectie afgerond')}>Inspectie afronden</Button>}
      </div>
    )
  } else if (screen === 'd-defect') {
    content = (
      <div className="screen-content">
        <SectionTitle eyebrow={activeInspection?.name ?? 'Geen project gekoppeld'} title="Nieuw gebrek" intro="Vul het gebrek in, van dakvlak tot foto." />
        {deviceMode === 'phone' && locationCard}
        <DraftFields draft={draft} onChange={setDraft} ctx={fieldCtx} mark={tried} />
        <SaveButton missing={missingKeys(draft).length} label="Opslaan" onSave={() => saveDefect('vast')} onBlocked={() => setTried(true)} />
      </div>
    )
  } else if (screen === 'defect-edit') {
    content = editing ? (
      <div className="screen-content">
        <SectionTitle eyebrow={`${editing.projectName} · ${editing.status}`} title="Gebrek bewerken" intro={`Geregistreerd op ${new Date(editing.createdAt).toLocaleDateString('nl-NL')}. Wijzig de velden en sla op.`} />
        {(editing.photo || editing.photoPath) && <div className="edit-photo"><PhotoThumb defect={editing} /></div>}
        <DraftFields draft={draft} onChange={setDraft} ctx={{ ...fieldCtx, sections: editSections }} mark hidePhoto />
        <SaveButton missing={missingKeys(draft).length} label="Opslaan" onSave={saveEdit} />
        {canDeleteDefect(editing) ? (
          <button type="button" className="action-button secondary danger" onClick={deleteEditing}>Verwijderen</button>
        ) : (
          <div className="field-note">Dit gebrek is definitief en door een ander geregistreerd: alleen kantoor kan het verwijderen.</div>
        )}
      </div>
    ) : (
      <div className="screen-content"><div className="office-empty">Gebrek niet gevonden (misschien is het verwijderd).</div></div>
    )
  } else if (screen === 'd-office') {
    const total = defects.length
    const checked = defects.filter((defect) => defect.status !== 'Te controleren').length
    const canFinish = activeInspection && !completedInspections.includes(activeInspection.id)
    const exportButton = <Button variant="dark" icon="send" onClick={exportBaudex} disabled={total === 0}>Export naar Baudex</Button>
    const thumb = (defect: Defect) => <PhotoThumb defect={defect} />
    const unsyncedBadge = (defect: Defect) => (sync.items.some((item) => item.table === 'defects' && item.id === defect.id) ? <small className="unsynced-badge">Nog niet gesynchroniseerd</small> : null)
    content = (
      <div className="screen-content office">
        <div className="office-title-row">
          <SectionTitle eyebrow="Ellen de Groot, Sales · Controle & overdracht" title="Kantoorweergave" intro="Tik op een status om deze te wijzigen." />
          {deviceMode === 'ipad' && <div className="office-send">{exportButton}</div>}
        </div>
        <div className="office-stats">
          <div><strong>{total}</strong><span>Gebreken</span></div><div><strong>{checked}</strong><span>Gecontroleerd</span></div><div><strong>{total - checked}</strong><span>Openstaand</span></div>
        </div>
        {total === 0 ? (
          <div className="office-empty">Nog geen gebreken. Registreer er een via Vaste velden, Spraak of Foto.</div>
        ) : deviceMode === 'ipad' ? (
          <div className="office-table live">
            <div className="office-table-head"><span>Foto</span><span>Onderdeel</span><span>Gebrek</span><span>Actie</span><span>Maat</span><span>Eigenschappen</span><span>Aantal</span><span>Status</span></div>
            {groupDefects(defects, projectLabel).map((group) => (
              <div className="office-group" key={group.key}>
                <div className="office-group-head"><strong>{group.project}</strong><span>{group.section}</span><small>{group.items.length} {group.items.length === 1 ? 'gebrek' : 'gebreken'}</small></div>
                {group.items.map((defect) => (
                  <div className="office-table-row" key={defect.id}>
                    {thumb(defect)}
                    <span>{defect.component || '—'}</span>
                    <span>{defect.defect}{defect.suggestedType && <small className="suggested-badge">Nieuw type voorgesteld: {defect.suggestedType}</small>}{unsyncedBadge(defect)}</span>
                    <span>{defect.action || '—'}</span>
                    <span>{fmtSize(defect)}</span>
                    <span>{defectProps(defect) || '—'}</span>
                    <span>{defect.count ?? '—'}</span>
                    <button className={`status-button ${statusClass(defect.status)}`} onClick={() => cycleStatus(defect.id)}>{defect.status}</button>
                    {defect.note && <div className="office-note-line">{defect.note}</div>}
                  </div>
                ))}
              </div>
            ))}
          </div>
        ) : (
          <div className="office-list">
            {groupDefects(defects, projectLabel).map((group) => (
              <div className="office-group" key={group.key}>
                <div className="office-group-head"><strong>{group.project}</strong><span>{group.section}</span><small>{group.items.length}</small></div>
                {group.items.map((defect, index) => (
                  <div className="office-row" key={defect.id}>
                    <div className="or-top">
                      {thumb(defect)}
                      <strong className="or-comp">{defect.component || '—'}</strong>
                      <button className={`status-button ${statusClass(defect.status)}`} onClick={() => cycleStatus(defect.id)}>{defect.status}</button>
                    </div>
                    <div className="or-defect">{defect.defect}{defect.suggestedType && <small className="suggested-badge">Nieuw type voorgesteld: {defect.suggestedType}</small>}{unsyncedBadge(defect)}</div>
                    <div className="or-meta">{[defect.action, fmtSize(defect), defect.count ? `${defect.count}×` : '', defectProps(defect)].filter((part) => part && part !== '—').join(' · ')}</div>
                    {defect.note && <div className="office-note-line">{defect.note}</div>}
                  </div>
                ))}
              </div>
            ))}
          </div>
        )}
        {deviceMode === 'phone' && exportButton}
        {canFinish && <Button variant="secondary" onClick={() => finish('Inspectie afgerond')}>Inspectie afronden</Button>}
      </div>
    )
  } else if (screen === 'e-record') {
    const wave = <div className="wave" aria-hidden="true">
      {[18, 30, 44, 26, 55, 38, 62, 32, 48, 24, 42, 20].map((height, index) => <i key={index} style={{ '--wave-height': `${height}px`, '--delay': `${index * 0.06}s` } as React.CSSProperties} />)}
    </div>
    const unsupported = !SpeechRec
    const microphone = <>
      {unsupported ? (
        <div className="speech-note"><Icon name="warning" size={18} /> Spraak werkt in Chrome of Safari</div>
      ) : (
        <>
          {wave}
          <div className="voice-timer">{seconds.toFixed(1).replace('.', ',')} sec</div>
          <button type="button" className={`mic-button ${recording ? (listening ? 'listening' : 'starting') : ''}`} onClick={toggleRecording} aria-pressed={recording} aria-label={recording ? 'Tik om te stoppen' : 'Tik om te starten'}>
            <Icon name="mic" size={38} /><span />
          </button>
          <div className="hold-label">{recording ? (listening ? 'Luisteren… tik om te stoppen' : 'Microfoon starten…') : 'Tik om te starten'}</div>
          <div className={`speech-status ${listening ? 'is-listening' : ''}`} aria-live="polite">
            <strong>{recording ? (listening ? '● Luisteren…' : 'Starten…') : 'Niet aan het opnemen'}</strong>
            <p>{transcript || (recording ? 'Spreek maar, de tekst verschijnt hier.' : 'Je tekst verschijnt hier.')}</p>
          </div>
        </>
      )}
      {speechNote && <div className="speech-note"><Icon name="warning" size={18} /> {speechNote}</div>}
      <div className="speech-fallback">
        <label className="speech-fallback-label" htmlFor="speech-typed">Of tik hier en gebruik de 🎙 van je toetsenbord</label>
        <textarea id="speech-typed" className="transcript-edit" rows={3} readOnly={recording} value={transcript} onChange={(event) => setTranscript(event.target.value)} placeholder="bijv. bitumen dak, scheur van 1,8 meter, Icopal" />
        <Button disabled={!transcript.trim() || recording} onClick={() => navigate('e-transcript')}>Verwerk tekst</Button>
      </div>
    </>
    const liveMulti = parseSpeechMulti(transcript, sectionNames, speechContext)
    const live = liveMulti.items[0] ?? parseSpeech('', sectionNames)
    const projectLive = parseProjectSpeech(transcript)
    const projectVoice = voiceMode === 'project'
    const voiceTitle = projectVoice
      ? <SectionTitle eyebrow="Nieuw project · Spraak" title="Vertel over het project" intro="Noem klant, adres, daktype en oppervlakte. Tik op de microfoon om te starten en opnieuw om te stoppen." />
      : <SectionTitle eyebrow={activeInspection ? `${activeInspection.name} · Spraak` : 'Spraak'} title="Vertel wat je ziet" intro="Tik op de microfoon, spreek je waarneming in en tik opnieuw om te stoppen." />
    content = deviceMode === 'ipad' ? (
      <div className={`voice-ipad ${recording ? 'is-recording' : ''}`}>
        <div className="voice-ipad-left">
          {voiceTitle}
          {microphone}
        </div>
        <div className="live-transcript">
          <div className="live-heading"><span><i className={recording ? 'active' : ''} /> Live transcriptie</span><small>{recording ? 'Luistert…' : 'Klaar voor opname'}</small></div>
          <div className={`live-copy ${recording ? 'speaking' : ''}`}>
            {transcript || 'Je gesproken tekst verschijnt hier tijdens het opnemen.'}
          </div>
          <div className="live-fields-title"><Icon name="sparkles" size={17} /> Herkende velden</div>
          <div className="live-fields">
            {projectVoice ? (
              <>
                <div><span>Klant</span><strong>{projectLive.client || '—'}</strong></div>
                <div><span>Adres</span><strong>{projectLive.address || '—'}</strong></div>
                <div><span>Daktype</span><strong>{projectLive.roofType || '—'}</strong></div>
                <div><span>Oppervlakte</span><strong>{projectLive.area ? `${projectLive.area} m²` : '—'}</strong></div>
              </>
            ) : (
              <>
                <div><span>Dakvlak</span><strong>{live.roofSection || '—'}</strong></div>
                <div><span>Onderdeel</span><strong>{live.component || '—'}</strong></div>
                <div><span>Gebrek</span><strong>{live.defect || (live.unknownType ? `? ${live.unknownType}` : '—')}</strong></div>
                <div><span>Actie</span><strong>{live.action || '—'}</strong></div>
                <div><span>Maat</span><strong>{live.size ? `${live.size}${live.width ? ` × ${live.width}` : ''} ${live.unit}` : '—'}</strong></div>
                <div><span>Eigenschappen</span><strong>{[live.material, live.brand, ...live.tags].filter(Boolean).join(', ') || '—'}</strong></div>
              </>
            )}
          </div>
        </div>
      </div>
    ) : (
      <div className={`voice-screen ${recording ? 'is-recording' : ''}`}>
        {voiceTitle}
        {microphone}
        <div className="voice-tip"><Icon name="sparkles" size={18} /> {projectVoice ? 'Noem klant, adres, daktype en oppervlakte voor het beste resultaat.' : 'Noem materiaal, merk, maat en aantal voor het beste resultaat.'}</div>
      </div>
    )
  } else if (screen === 'e-loading' || screen === 'f-loading') {
    const isVoice = screen === 'e-loading'
    content = (
      <div className="loading-screen">
        <div className="loader-orbit">
          <div className="loader-core"><Icon name={isVoice ? 'mic' : 'sparkles'} size={30} /></div>
          <span /><span /><span />
        </div>
        <SectionTitle title={isVoice ? 'We luisteren…' : 'Foto verwerken…'} intro={isVoice ? 'Je opname wordt omgezet naar tekst.' : 'Een voorbeeld-suggestie wordt klaargezet.'} />
        <div className="loading-line"><span /></div>
      </div>
    )
  } else if (screen === 'e-transcript') {
    const found = voiceMode === 'project'
      ? Object.entries(parseProjectSpeech(transcript)).filter(([key, value]) => ['client', 'address', 'city', 'roofType', 'area', 'contact', 'phone', 'rgsReference', 'notes'].includes(key) && value).length
      : Object.entries(parseSpeechMulti(transcript, sectionNames, speechContext).items[0] ?? parseSpeech('', sectionNames)).filter(([key, value]) => ['roofSection', 'component', 'defect', 'action', 'size', 'material', 'brand', 'tags', 'count', 'unknownType', 'note'].includes(key) && (Array.isArray(value) ? value.length > 0 : value)).length
    content = (
      <div className="screen-content">
        <SectionTitle eyebrow="Automatisch uitgeschreven" title="Transcriptie" intro="Controleer de tekst en pas hem aan waar nodig." />
        <div className="transcript-card">
          <div className="quote-mark">“</div>
          <textarea className="transcript-edit" rows={6} value={transcript} onChange={(event) => setTranscript(event.target.value)} placeholder="Geen tekst herkend. Typ hier wat je ziet." aria-label="Transcriptie bewerken" />
        </div>
        <div className="detected"><Icon name="sparkles" size={17} /> {found} {found === 1 ? 'veld' : 'velden'} herkend{voiceMode !== 'project' && parseSpeechMulti(transcript, sectionNames, speechContext).items.length > 1 ? ` · ${parseSpeechMulti(transcript, sectionNames, speechContext).items.length} gebreken` : ''}</div>
        <div className="button-stack">
          <Button disabled={!transcript.trim()} onClick={() => {
            if (voiceMode === 'project') {
              const { draft: parsedProject, roofTypeCandidates: roofTypes } = parseProjectDetailed(transcript)
              setRoofTypeCandidates(roofTypes)
              void db.logSpeech({ mode: 'project', raw: transcript, alternatives: altLogRef.current, count: 1, email: session?.email ?? '', result: [parsedProject], stopReason: stopInfoRef.current.reason, seconds: stopInfoRef.current.seconds })
              setProjectDraft(parsedProject)
              navigate('project-check')
            } else fillFromTranscript(transcript, true)
          }}>Velden invullen</Button>
          <Button variant="secondary" onClick={() => { setTranscript(''); setSeconds(0); navigate('e-record') }}>Opnieuw</Button>
        </div>
      </div>
    )
  } else if (screen === 'e-check' && batch.length > 0) {
    const reRecognize = (
      <details className="transcript-details">
        <summary>Transcriptie bekijken of aanpassen</summary>
        <textarea className="transcript-edit" rows={5} value={transcript} onChange={(event) => setTranscript(event.target.value)} aria-label="Transcriptie" />
        <Button variant="secondary" icon="sparkles" disabled={!transcript.trim()} onClick={() => { if (window.confirm('Alle velden opnieuw invullen uit deze tekst? Handmatige wijzigingen in de velden gaan verloren.')) fillFromTranscript(transcript, false) }}>Opnieuw herkennen</Button>
      </details>
    )
    const update = (id: string, next: Draft) => setBatch((current) => current.map((item) => (item.id === id ? { ...item, draft: next } : item)))
    const missingPer = batch.map((item) => missingKeys(item.draft).length)
    const missingTotal = missingPer.reduce((sum, count) => sum + count, 0)
    content = (
      <div className="screen-content">
        <SectionTitle eyebrow="Controle" title={`${batch.length} gebreken herkend`} intro="Elk gebrek staat los: pas het aan of verwijder het als het niet klopt." />
        {deviceMode === 'phone' && locationCard}
        {batch.map((item, index) => {
          const itemCtx: FieldCtx = {
            ...fieldCtx,
            unknownType: item.unknownType,
            onAddUnknown: () => addUnknownType(item.draft, item.unknownType, (next) => update(item.id, next), () => setBatch((current) => current.map((other) => (other.id === item.id ? { ...other, unknownType: '' } : other)))),
            onDismissUnknown: () => dismissUnknownType(item.draft, item.unknownType, (next) => update(item.id, next), () => setBatch((current) => current.map((other) => (other.id === item.id ? { ...other, unknownType: '' } : other)))),
          }
          return (
            <section className={`batch-card ${missingPer[index] ? 'has-missing' : ''}`} key={item.id} aria-label={`Gebrek ${index + 1}`} data-card={index}>
              <div className="batch-head">
                <strong>{missingPer[index] > 0 && <span className="missing-dot" aria-label={`${missingPer[index]} velden ontbreken`}>{missingPer[index]}</span>}Gebrek {index + 1}{item.draft.component ? ` · ${item.draft.component}` : ''}</strong>
                <button type="button" className="batch-remove" onClick={() => { const rest = batch.filter((other) => other.id !== item.id); setBatch(rest); if (!rest.length) navigate('e-record') }}>Verwijderen</button>
              </div>
              {item.recognized
                .filter((found) => (found.kind === 'Merk' ? item.draft.brand : item.draft.material) === found.name && compactText(found.from) !== compactText(found.name))
                .map((found) => <div className="recognized-note" key={found.kind}>Herkend als <strong>{found.name}</strong> (uit ‘{found.from}’)</div>)}
              {item.hints.source && <div className="source-line">Tekst: “{item.hints.source}”</div>}
              <DraftFields draft={item.draft} onChange={(next) => update(item.id, next)} ctx={itemCtx} mark hints={item.hints} />
            </section>
          )
        })}
        {reRecognize}
        <SaveButton missing={missingTotal} label={batch.length === 1 ? 'Bevestig' : `Bevestig alle ${batch.length}`} onSave={saveBatch} />
        <Button variant="secondary" onClick={() => navigate('e-record')}>Opnieuw</Button>
      </div>
    )
  } else if (screen === 'e-check') {
    const reRecognize = (
      <details className="transcript-details">
        <summary>Transcriptie bekijken of aanpassen</summary>
        <textarea className="transcript-edit" rows={5} value={transcript} onChange={(event) => setTranscript(event.target.value)} aria-label="Transcriptie" />
        <Button variant="secondary" icon="sparkles" disabled={!transcript.trim()} onClick={() => { if (window.confirm('Alle velden opnieuw invullen uit deze tekst? Handmatige wijzigingen in de velden gaan verloren.')) fillFromTranscript(transcript, false) }}>Opnieuw herkennen</Button>
      </details>
    )
    content = (
      <div className="screen-content">
        <SectionTitle eyebrow="Controle" title="Klopt dit zo?" intro="Pas de herkende velden aan als dat nodig is." />
        {deviceMode === 'phone' && locationCard}
        {recognized
          .filter((item) => (item.kind === 'Merk' ? draft.brand : draft.material) === item.name && compactText(item.from) !== compactText(item.name))
          .map((item) => <div className="recognized-note" key={item.kind}>Herkend als <strong>{item.name}</strong> (uit ‘{item.from}’)</div>)}
        {singleHints.source && <div className="source-line">Tekst: “{singleHints.source}”</div>}
        <DraftFields draft={draft} onChange={setDraft} ctx={fieldCtx} mark hints={singleHints} />
        {reRecognize}
        <SaveButton missing={missingKeys(draft).length} label="Bevestig" onSave={() => saveDefect('spraak')} />
        <Button variant="secondary" onClick={() => navigate('e-record')}>Opnieuw</Button>
      </div>
    )
  } else if (screen === 'f-camera') {
    const showing = previewUrl ?? draftPhoto
    const camera = (
      <div className="camera-screen">
        {previewFailed ? (
          <div className="camera-failed" role="alert">De foto kan niet worden getoond. De reden staat in de rode balk bovenin.</div>
        ) : (
          <img
            src={showing ?? PHOTO}
            alt={showing ? 'Jouw foto van het gebrek' : 'Voorbeeld van een scheur in een buitenmuur'}
            onError={previewUrl ? () => { setPreviewFailed(true); db.reportError(`De foto kon niet worden getoond (${photoInfo}).`) } : undefined}
          />
        )}
        {activeInspection && <div className="camera-location"><Icon name="pin" size={14} /> {activeInspection.name}{draft.roofSection ? ` · ${draft.roofSection}` : ''}</div>}
        {!showing && <div className="camera-guide"><span /><span /><span /><span /></div>}
      </div>
    )
    // One clear action: "Foto maken"; after a photo: retake or use it
    const captureButton = showing ? (
      <div className="camera-actions">
        <PhotoCapture className="action-button secondary capture-button" onFile={onPhotoChosen}>Opnieuw</PhotoCapture>
        <Button onClick={useCapturedPhoto} icon="check" disabled={photoBusy || !draftPhoto}>{photoBusy ? 'Verkleinen…' : 'Gebruik foto'}</Button>
      </div>
    ) : (
      <>
        <p className="camera-help">Tik op Foto maken om de camera te openen</p>
        <PhotoCapture className="action-button primary capture-button" onFile={onPhotoChosen}>
          <Icon name="camera" size={20} /> Foto maken
        </PhotoCapture>
      </>
    )
    content = deviceMode === 'ipad' ? (
      <div className="photo-ipad">
        <div className="ipad-camera-panel">{camera}</div>
        <div className="ipad-ai-panel">
          <SectionTitle eyebrow={activeInspection ? `${activeInspection.name} · Foto` : 'Foto'} title="Maak een foto" intro="Zorg dat het gebrek scherp en volledig in beeld staat." />
          <div className="ai-waiting"><span><Icon name="sparkles" size={28} /></span><strong>Klaar voor foto</strong><p>Na de foto verschijnt hier een AI-suggestie (voorbeeld) die je zelf bevestigt of aanpast.</p></div>
          {captureButton}
        </div>
      </div>
    ) : (
      <div className="camera-phone">
        {camera}
        <div className="camera-phone-action">{captureButton}</div>
      </div>
    )
  } else if (screen === 'f-result') {
    const resultDetails = <>
      <SectionTitle eyebrow={activeInspection ? `${activeInspection.name} · Foto` : 'Foto'} title="AI-suggestie" intro="Dit is een voorbeeldwaarde. Bevestig of pas hem aan." />
      <div className="ai-card">
        <div className="ai-heading"><span><Icon name="sparkles" size={18} /></span><div><small>Suggestie</small><strong>{AI_SUGGESTION.component}</strong></div><b>Voorbeeld</b></div>
        <div className="ai-grid"><div><span>Actie</span><strong>{AI_SUGGESTION.action}</strong></div><div><span>Geschatte maat</span><strong>{AI_SUGGESTION.size} {AI_SUGGESTION.unit}</strong></div></div>
      </div>
      <Button onClick={() => navigate('f-confirm')}>Controleren</Button>
    </>
    const photo = <div className="analysis-photo"><img src={draftPhoto ?? PHOTO} alt="Jouw foto van het gebrek" /></div>
    content = deviceMode === 'ipad' ? (
      <div className="photo-ipad result">
        <div className="ipad-result-photo">{photo}</div>
        <div className="ipad-ai-panel">{resultDetails}</div>
      </div>
    ) : (
      <div className="screen-content photo-result">
        {photo}
        {resultDetails}
      </div>
    )
  } else {
    content = (
      <div className="screen-content">
        <SectionTitle eyebrow={activeInspection ? activeInspection.name : 'Foto controleren'} title="Bevestig het gebrek" intro="Pas de AI-suggestie aan als dat nodig is." />
        <div className="confirm-photo-row">
          <img src={draftPhoto ?? PHOTO} alt="Jouw foto van het gebrek" />
          <div><span>AI-suggestie</span><strong>Voorbeeldwaarde</strong></div>
          <Icon name="sparkles" size={20} />
        </div>
        {deviceMode === 'phone' && locationCard}
        <DraftFields draft={draft} onChange={setDraft} ctx={fieldCtx} mark />
        <SaveButton missing={missingKeys(draft).length} label="Opslaan" onSave={() => saveDefect('foto')} />
      </div>
    )
  }

  const isPlanningScreen = /^(planning|project|lists|start)/.test(screen) || (voiceMode === 'project' && screen.startsWith('e-'))

  if (!supabaseConfigured) {
    return (
      <main className={`app-shell mode-${deviceMode}`}>
        <div className={`phone device-${deviceMode} login-frame`}>
          <div className="login-screen">
            <FullLogo />
            <div className="brand-row">
              <div>
                <div className="brand-name">RooFlow</div>
                <div className="brand-sub">Schadenberg Dakwerken</div>
              </div>
            </div>
            <div className="login-heading">
              <div className="eyebrow">Configuratie ontbreekt</div>
              <div className="page-title">Supabase is niet ingesteld</div>
            </div>
            <div className="login-error" role="alert">
              Stel <strong>VITE_SUPABASE_URL</strong> en <strong>VITE_SUPABASE_ANON_KEY</strong> in als omgevingsvariabelen (zie .env.example) en bouw of deploy de app opnieuw.
            </div>
          </div>
        </div>
      </main>
    )
  }

  if (!authReady) {
    return (
      <main className={`app-shell mode-${deviceMode}`}>
        <div className={`phone device-${deviceMode} login-frame`}><div className="login-screen"><div className="page-intro">Laden…</div></div></div>
      </main>
    )
  }

  if (!session) {
    return (
      <main className={`app-shell mode-${deviceMode}`}>
        <div className={`phone device-${deviceMode} login-frame`}>
          <LoginScreen view={deviceMode} onViewChange={setDeviceMode} />
        </div>
      </main>
    )
  }

  if (dataState !== 'ready') {
    return (
      <main className={`app-shell mode-${deviceMode}`}>
        <div className={`phone device-${deviceMode} login-frame`}>
          <div className="login-screen">
            <FullLogo />
            <div className="brand-row">
              <div>
                <div className="brand-name">RooFlow</div>
                <div className="brand-sub">Schadenberg Dakwerken</div>
              </div>
            </div>
            {dataState === 'error' ? (
              <>
                <div className="login-heading">
                  <div className="eyebrow">Geen verbinding</div>
                  <div className="page-title">Gegevens laden mislukt</div>
                </div>
                <div className="login-error" role="alert">{dataError || 'Controleer je internetverbinding en probeer het opnieuw.'}</div>
                <Button onClick={() => void loadAll()}>Opnieuw proberen</Button>
                <Button variant="secondary" onClick={logout}>Uitloggen</Button>
              </>
            ) : (
              <div className="page-intro" role="status">Gegevens laden…</div>
            )}
          </div>
        </div>
      </main>
    )
  }

  const tabs: { label: string; icon: IconName; target: Screen; active: boolean }[] = [
    { label: 'Planning', icon: 'building', target: 'planning', active: isOffice ? isPlanningScreen && screen !== 'start-pick' : /^planning/.test(screen) },
    { label: 'Nieuw gebrek', icon: 'plus', target: 'd-defect', active: screen === 'start-pick' || (!isPlanningScreen && /^[def]-/.test(screen) && screen !== 'd-office') },
    isOffice
      ? { label: 'Kantoor', icon: 'list', target: 'd-office', active: screen === 'd-office' }
      : { label: 'Projecten', icon: 'list', target: 'projects', active: /^project/.test(screen) },
  ]

  return (
    <main className={`app-shell mode-${deviceMode}`}>
      <div className={`phone device-${deviceMode} ${isMobile ? 'has-tabbar' : ''}`}>
        {screen !== 'home' && deviceMode === 'ipad' && !isPlanningScreen && <IpadSidebar screen={screen} activeInspection={activeInspection} defects={defects} user={session} location={location} onLocationChange={setLooseLocation} onNavigate={(next) => next === 'home' ? goHome() : navigate(next)} />}
        <div className={screen !== 'home' && deviceMode === 'ipad' && !isPlanningScreen ? 'ipad-workspace' : 'screen-frame'}>
          {screen !== 'home' && <Header onBack={goBack} onHome={goHome} onLogout={logout} onSettings={isOffice ? () => navigate('lists') : undefined} label={titleByScreen[screen] ?? ''} user={`${session.name} · ${session.role}`} logo={!(deviceMode === 'ipad' && !isPlanningScreen)} />}
          <div className="screen-slide" key={screen}>{content}</div>
        </div>
        {(!sync.online || sync.error || sync.pending > 0) && (
          <div className={`sync-banner ${sync.error ? 'is-error' : ''}`} role="alert">
            <span>{sync.error || (sync.online ? `${sync.pending} ${sync.pending === 1 ? 'wijziging wacht' : 'wijzigingen wachten'} op synchronisatie` : `Offline – wijzigingen worden later opgeslagen${sync.pending ? ` (${sync.pending} wachtend)` : ''}`)}</span>
            {screen !== 'sync' && <button type="button" onClick={() => navigate('sync')}>Details</button>}
            {sync.error && <button type="button" onClick={db.clearError}>OK</button>}
          </div>
        )}
        {isMobile && (
          <nav className="tabbar" aria-label="Hoofdmenu">
            {tabs.map((tab) => (
              <button key={tab.label} className={tab.active ? 'active' : ''} onClick={() => goTab(tab.target)} aria-current={tab.active ? 'page' : undefined}>
                <Icon name={tab.icon} size={22} />
                <span>{tab.label}</span>
              </button>
            ))}
          </nav>
        )}
        {editor && (
          <AppointmentEditor
            initial={editor}
            projects={projects}
            onSave={saveAppt}
            onDelete={removeAppt}
            onOpenProject={openProject}
            onClose={() => setEditor(null)}
          />
        )}
        {toast && <div className="toast"><span><Icon name="check" size={17} /></span>{toast}</div>}
      </div>
      <div className="photo-credit">RooFlow · Schadenberg Dakwerken · Foto: Lallaoke via Unsplash</div>
    </main>
  )
}

export type { Project, Defect, ListsData, RoofSection }
export default App
