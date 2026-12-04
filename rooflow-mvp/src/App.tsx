import { useEffect, useRef, useState, type ChangeEvent, type FormEvent, type ReactNode } from 'react'
import type { User } from '@supabase/supabase-js'
import { supabase, supabaseConfigured } from './lib/supabase'
import gebrekenData from './data/gebreken.json'
import { addDays, deleteAppointment, getAppointments, isoWeekNumber, parseISODate, saveAppointment, startOfWeek, toISODate, type Appointment } from './agendaService'

type Screen =
  | 'home'
  | 'planning'
  | 'project-detail'
  | 'project-new'
  | 'project-check'
  | 'planning-method'
  | 'd-inspection'
  | 'd-defect'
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
  notes: string
  createdAt: string
}

type ProjectFields = Omit<Project, 'id' | 'createdAt' | 'roofSections'>

type ProjectDraft = {
  name: string
  client: string
  address: string
  city: string
  contact: string
  phone: string
  roofType: string
  area: string
  notes: string
}

const EMPTY_PROJECT_DRAFT: ProjectDraft = { name: '', client: '', address: '', city: '', contact: '', phone: '', roofType: '', area: '', notes: '' }
const ROOF_TYPES = ['Bitumen plat dak', 'EPDM', 'PVC', 'Schuin dak (pannen)', 'Anders']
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
  notes: d.notes.trim(),
})

function seedProjects(): Project[] {
  const createdAt = new Date().toISOString()
  const sections = (id: string): RoofSection[] => [{ id: `${id}-dv1`, name: 'Dakvlak 1' }]
  return [
    { id: 'zaandam', name: 'Bedrijfspand Zaandam', client: '', address: 'Industrieweg 14', city: 'Zaandam', roofSections: sections('zaandam'), contact: 'Sander de Boer', phone: '06 12 34 56 78', roofType: 'Bitumen plat dak', area: 850, notes: 'Sleutel bij receptie, dakluik via trappenhuis B', createdAt },
    { id: 'purmerend', name: 'Basisschool De Linde', client: '', address: 'Lindelaan 3', city: 'Purmerend', roofSections: sections('purmerend'), contact: 'Marieke Jansen', phone: '06 87 65 43 21', roofType: 'EPDM', area: 420, notes: 'Aanmelden bij conciërge, ladder staat in berging', createdAt },
    { id: 'amsterdam', name: 'Loods Amsterdam-Noord', client: '', address: 'Buiksloterweg 88', city: 'Amsterdam', roofSections: sections('amsterdam'), contact: 'Niels Vermeer', phone: '06 45 67 89 01', roofType: 'Bitumen met lichtkoepels', area: 1200, notes: 'Melden bij slagboom, toegang via technische ruimte', createdAt },
  ]
}

function seedAppointments(): Appointment[] {
  const monday = startOfWeek(new Date())
  return [
    { id: 'seed-1', projectId: 'zaandam', date: toISODate(monday), time: '08:30' },
    { id: 'seed-2', projectId: 'purmerend', date: toISODate(addDays(monday, 1)), time: '11:00' },
    { id: 'seed-3', projectId: 'amsterdam', date: toISODate(addDays(monday, 2)), time: '14:00' },
  ]
}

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

// Runs once per page load: stored projects, or the demo projects the first time.
function loadProjects(): { projects: Project[]; seeded: boolean } {
  try {
    const raw = localStorage.getItem(PROJECTS_KEY)
    if (raw) {
      const value = JSON.parse(raw)
      if (Array.isArray(value)) return { projects: (value as Record<string, unknown>[]).map(normalizeProject), seeded: false }
    }
  } catch { /* fall through to demo data */ }
  return { projects: seedProjects(), seeded: true }
}
const projectsLoad = loadProjects()

const PHOTO =
  'https://images.unsplash.com/photo-1694415847950-973e7dcca94d?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&ixlib=rb-4.1.0&q=80&w=1080'

type DefectStatus = 'Te controleren' | 'Gecontroleerd' | 'Definitief'
const STATUS_ORDER: DefectStatus[] = ['Te controleren', 'Gecontroleerd', 'Definitief']

type LocationFields = { projectName: string; client: string; address: string; city: string }
const EMPTY_LOCATION: LocationFields = { projectName: '', client: '', address: '', city: '' }

type Defect = {
  id: string
  projectId: string | null
  projectName: string
  /** Location snapshot at the time of saving (also for loose defects) */
  location: LocationFields
  category: string
  roofSection: string
  material: string
  type: string
  size: number
  unit: string
  brand: string
  count: number
  status: DefectStatus
  photo?: string
  source: 'vast' | 'spraak' | 'foto'
  createdAt: string
}

type Draft = { category: string; roofSection: string; material: string; type: string; size: string; unit: string; brand: string; count: string }

// Lists come from src/data/gebreken.json (copied from "Standaard gebreken Dakheboud.xlsx").
type TypeEntry = { name: string; label: string; descriptions: string[] }
type CategoryData = { id: string; name: string; materials: string[]; brands: string[]; types: TypeEntry[] }
const CATEGORIES = gebrekenData.categories as CategoryData[]
const DEFAULT_CATEGORY = CATEGORIES[0].name
const categoryOf = (name: string) => CATEGORIES.find((category) => category.name === name) ?? CATEGORIES[0]

const EMPTY_DRAFT: Draft = { category: DEFAULT_CATEGORY, roofSection: '', material: '', type: '', size: '', unit: 'm²', brand: '', count: '1' }
const UNITS = ['m²', 'm¹', 'st']
const AI_SUGGESTION: Draft = { category: 'Dakbedekking', roofSection: '', material: 'SBS bitumen', type: 'Craquelé', size: '1,8', unit: 'm¹', brand: '', count: '1' }
const CUSTOM_TYPES_KEY = 'rooflow.customtypes.v1'
const LOCATION_KEY = 'rooflow.location.v1'

type CustomTypes = Record<string, string[]>
const typeOptions = (category: string, custom: CustomTypes) => [
  ...categoryOf(category).types.map((type) => type.label),
  ...(custom[category] ?? []).filter((label) => !categoryOf(category).types.some((type) => type.label.toLowerCase() === label.toLowerCase())),
]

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
  const meta = (user.user_metadata ?? {}) as { name?: unknown; role?: unknown }
  const metaName = typeof meta.name === 'string' ? meta.name.trim() : ''
  const name = metaName || email.split('@')[0] || 'Gebruiker'
  const role = typeof meta.role === 'string' && meta.role.toLowerCase() === 'kantoor' ? 'Kantoor' : 'Dakdekker'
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

function loadDefects(): Defect[] {
  // Older data: inspectionId/inspectionName -> projectId/projectName; no category, roof section or location;
  // material "Bitumen" -> "SBS bitumen".
  const raw = loadStored<Record<string, unknown>[]>(DEFECTS_KEY, [])
  return raw.map((entry) => {
    const { inspectionId, inspectionName, ...rest } = entry
    const projectId = (rest.projectId ?? inspectionId ?? null) as string | null
    const project = projectsLoad.projects.find((item) => item.id === projectId)
    const projectName = (rest.projectName ?? inspectionName ?? 'Geen project') as string
    const material = rest.material === 'Bitumen' ? 'SBS bitumen' : (rest.material as string | undefined) ?? ''
    return {
      ...rest,
      projectId,
      projectName,
      material,
      category: (rest.category as string | undefined) ?? DEFAULT_CATEGORY,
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
const fmtNum = (n: number) => String(n).replace('.', ',')
const fmtSize = (d: Defect) => `${fmtNum(d.size)} ${d.unit}`
const statusClass = (status: string) => `s${status.replace(/ /g, '-').toLowerCase()}`
const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8)

const NUM_WORDS: Record<string, string> = { nul: '0', één: '1', een: '1', twee: '2', drie: '3', vier: '4', vijf: '5', zes: '6', zeven: '7', acht: '8', negen: '9', tien: '10' }
const NUM_WORD_PATTERN = Object.keys(NUM_WORDS).join('|')

type ParsedSpeech = Draft & { unknownType: string }

const CATEGORY_KEYWORDS: [RegExp, string][] = [
  [/ballast/, 'Ballast'],
  [/doorvoer/, 'Doorvoeren'],
  [/lood/, 'Loodslabben / loodvervanger'],
  [/opgaand|dakrand/, 'Dakranden / opgaand werk'],
]

// "Plooivorming" -> "plooi", "Hemelwaterafvoeren" -> "hemelwaterafvoer": loose match on speech.
const typeStem = (label: string) => {
  const base = label.toLowerCase().split('/')[0].trim()
  const stem = base.replace(/vorming$/, '').replace(/(ing|en|s)$/, '')
  return stem.length >= 4 ? stem : base
}

const DEFECT_WORDS = /(?<!\p{L})(scheur\p{L}*|vocht\p{L}*|lek\p{L}*|corros\p{L}*|roest\p{L}*|loszit\p{L}*|gat(?:en)?|beschadig\p{L}*|schimmel|rot|kapot|defect)(?!\p{L})/u

function parseSpeech(text: string, sections: string[] | null = null): ParsedSpeech {
  const out: ParsedSpeech = { ...EMPTY_DRAFT, count: '', unknownType: '' }
  let t = text.toLowerCase()
  t = t.replace(new RegExp(`(?<!\\p{L})(${NUM_WORD_PATTERN})\\s+komma\\s+(${NUM_WORD_PATTERN})(?!\\p{L})`, 'gu'), (_m, a: string, b: string) => `${NUM_WORDS[a]},${NUM_WORDS[b]}`)
  t = t.replace(new RegExp(`(?<!\\p{L})(${NUM_WORD_PATTERN})(?=\\s*(?:meter|vierkante|stuks?|keer)(?!\\p{L}))`, 'gu'), (w) => NUM_WORDS[w])

  // Roof section: "dakvlak A", "dakvlak 2", "dakvlak noord"
  const section = t.match(/dakvlak\s+(?!(?:is|heeft|van|en|met|bij|op|in|de|het|een|plat)(?!\p{L}))([\p{L}\d]+)/u)
  if (section) {
    const token = NUM_WORDS[section[1]] ?? section[1]
    const name = `Dakvlak ${token.length === 1 && /\p{L}/u.test(token) ? token.toUpperCase() : token}`
    out.roofSection = sections?.find((item) => item.toLowerCase() === name.toLowerCase()) ?? name
  }

  // Category: spoken keyword, else the category of the matched defect type (roof covering first).
  const forced = CATEGORY_KEYWORDS.find(([pattern]) => pattern.test(t))?.[1]
  const candidates = forced ? [categoryOf(forced)] : CATEGORIES.filter((category) => category.name === DEFAULT_CATEGORY)
  let hit: { category: string; label: string; length: number } | null = null
  const scan = (list: CategoryData[]) => {
    for (const category of list) {
      for (const type of category.types) {
        const stem = typeStem(type.label)
        if (t.includes(stem) && (!hit || stem.length > hit.length)) hit = { category: category.name, label: type.label, length: stem.length }
      }
    }
  }
  scan(candidates)
  // Other categories only when no roof-covering type matched; lead is only used when asked for ("lood").
  if (!hit && !forced) scan(CATEGORIES.filter((category) => category.name !== DEFAULT_CATEGORY && !/^Lood/.test(category.name)))
  const found = hit as { category: string; label: string; length: number } | null
  out.category = found?.category ?? forced ?? DEFAULT_CATEGORY
  if (found) out.type = found.label
  else {
    const unknown = t.match(DEFECT_WORDS)
    if (unknown) out.unknownType = unknown[1]
  }

  const category = categoryOf(out.category)
  const materials: [RegExp, string][] = [[/sbs/, 'SBS bitumen'], [/(?<!\p{L})app(?!\p{L})/u, 'APP bitumen'], [/epdm/, 'EPDM'], [/pvc/, 'PVC'], [/tpo/, 'TPO']]
  const material = materials.find(([pattern]) => pattern.test(t))?.[1]
  if (material && category.materials.includes(material)) out.material = material

  const brand = category.brands.find((item) => item !== 'Anders' && new RegExp(`(?<!\\p{L})${item.toLowerCase()}(?!\\p{L})`, 'u').test(t))
  if (brand) out.brand = brand

  const size = t.match(/(\d+(?:[.,]\d+)?)\s*(vierkante\s*meter|vierkante|m²|m\s*2|strekkende\s*meter|m1|m¹|meter|m)(?!\p{L})/u)
  if (size) {
    out.size = size[1].replace('.', ',')
    out.unit = /vierkante|²|2/.test(size[2]) ? 'm²' : 'm¹'
  }

  const count = t.match(/(\d+)\s*(?:stuks|stuk|keer)(?!\p{L})/u) ?? t.match(/aantal\s*(?:van\s*)?(\d+)/)
  if (count) out.count = count[1]
  return out
}

function parseProjectSpeech(text: string): ProjectDraft {
  const out: ProjectDraft = { ...EMPTY_PROJECT_DRAFT }
  const original = text.replace(/\s+/g, ' ').trim()
  let t = original.toLowerCase()
  t = t.replace(new RegExp(`(?<!\\p{L})(${NUM_WORD_PATTERN})\\s+komma\\s+(${NUM_WORD_PATTERN})(?!\\p{L})`, 'gu'), (_m, a: string, b: string) => `${NUM_WORDS[a]},${NUM_WORDS[b]}`)

  // Client: the words after "klant" or "voor", up to a stop word, comma or number.
  const stop = '(?=[,.;]|\\s+(?:aan|op|in|te|bij|met|van|dak|daktype|oppervlakte|adres|contact|contactpersoon|telefoon|is|heeft|en)(?!\\p{L})|\\s+\\d|$)'
  const client = original.match(new RegExp(`(?:klant(?:naam)?\\s+(?:is\\s+|heet\\s+)?|(?<!\\p{L})voor\\s+(?!een(?!\\p{L})|het(?!\\p{L})|de(?!\\p{L})|dit(?!\\p{L}))|(?<!\\p{L})klant\\s+)([\\p{L}0-9&'’ -]+?)${stop}`, 'iu'))
  if (client) out.client = client[1].trim()

  // Address: street + number, optionally followed by the place ("in Zaandam"); else the place alone; else "adres ...".
  const street = original.match(/(?<![\p{L}'’-])((?:\p{Lu}[\p{L}'’-]*\s)?[\p{L}'’-]*?(?:straat|laan|weg|plein|gracht|singel|dijk|kade|steeg|pad|hof|plantsoen|dreef|boulevard|park)\s+\d+\s?[a-zA-Z]?)(?![\p{L}\d])/u)
  const place = original.match(/(?<!\p{L})(?:in|te)\s+(\p{Lu}[\p{L}-]+(?:\s\p{Lu}[\p{L}-]+)?)/u)
  if (street) out.address = street[1].trim()
  else {
    const explicit = original.match(/adres\s+(?:is\s+)?([^,.]+)/i)
    if (explicit) out.address = explicit[1].trim()
  }
  if (place) out.city = place[1]
  else {
    const explicitCity = original.match(/plaats\s+(?:is\s+)?(\p{Lu}[\p{L}-]+(?:\s\p{Lu}[\p{L}-]+)?)/u)
    if (explicitCity) out.city = explicitCity[1]
  }

  const material = t.match(/bitumen|bitumineus|epdm|pvc/)
  if (material) {
    const label = material[0].startsWith('bitum') ? 'Bitumen' : material[0].toUpperCase()
    out.roofType = /plat/.test(t) && label === 'Bitumen' ? 'Bitumen plat dak' : label
  } else if (/plat dak/.test(t)) out.roofType = 'Plat dak'
  else if (/schuin|pannen/.test(t)) out.roofType = 'Schuin dak (pannen)'

  const area = t.match(/(\d+(?:[.,]\d+)*)\s*(?:vierkante\s*meter|vierkante|m²|m\s*2|m(?!\p{L}))/u) ?? t.match(/oppervlakte\s*(?:van\s*|is\s*)?(\d+(?:[.,]\d+)*)/)
  if (area) out.area = /^\d{1,3}(\.\d{3})+$/.test(area[1]) ? area[1].replace(/\./g, '') : area[1].replace('.', ',')

  const contact = original.match(/contact(?:persoon)?\s+(?:is\s+)?(\p{Lu}[\p{L}'’-]+(?:\s(?:van|de|der|den|ten|ter)){0,2}(?:\s\p{Lu}[\p{L}'’-]+)?)/u)
  if (contact) out.contact = contact[1]
  const phone = original.match(/(0\d(?:[\s-]?\d){8})/)
  if (phone) out.phone = phone[1]

  out.name = out.client || out.address
  return out
}

function resizeImage(file: File, maxWidth = 800): Promise<string> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file)
    const img = new Image()
    img.onload = () => {
      const scale = Math.min(1, maxWidth / img.width)
      const canvas = document.createElement('canvas')
      canvas.width = Math.round(img.width * scale)
      canvas.height = Math.round(img.height * scale)
      const ctx = canvas.getContext('2d')
      if (!ctx) {
        URL.revokeObjectURL(url)
        reject(new Error('canvas'))
        return
      }
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
      URL.revokeObjectURL(url)
      resolve(canvas.toDataURL('image/jpeg', 0.8))
    }
    img.onerror = () => {
      URL.revokeObjectURL(url)
      reject(new Error('image'))
    }
    img.src = url
  })
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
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

function Header({
  onBack,
  onHome,
  onLogout,
  label,
  user,
}: {
  onBack: () => void
  onHome: () => void
  onLogout: () => void
  label: string
  user: string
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
        <button className="icon-button" onClick={onHome} aria-label="Naar start">
          <Icon name="home" size={20} />
        </button>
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
      <div className="brand-row">
        <div className="brand-mark"><Icon name="roof" size={24} /></div>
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
  customTypes: CustomTypes
  unknownType: string
  onAddUnknown: () => void
  onDismissUnknown: () => void
}

function withCategory(draft: Draft, category: string, custom: CustomTypes): Draft {
  const data = categoryOf(category)
  return {
    ...draft,
    category,
    material: data.materials.includes(draft.material) ? draft.material : '',
    brand: data.brands.includes(draft.brand) ? draft.brand : '',
    type: typeOptions(category, custom).includes(draft.type) ? draft.type : '',
  }
}

type PickProps = { draft: Draft; onChange: (draft: Draft) => void; ctx: FieldCtx }

function CategoryPick({ draft, onChange, ctx }: PickProps) {
  return (
    <div className="choice-section">
      <div className="choice-title"><Icon name="list" size={19} /> Categorie</div>
      <ChipGroup options={CATEGORIES.map((category) => category.name)} value={draft.category} onChange={(category) => onChange(withCategory(draft, category, ctx.customTypes))} />
    </div>
  )
}

function SectionPick({ draft, onChange, ctx }: PickProps) {
  if (!ctx.sections) {
    return (
      <div className="choice-section">
        <label className="choice-title" htmlFor="draft-section"><Icon name="roof" size={19} /> Dakvlak <span>*</span></label>
        <div className="measure-input">
          <input id="draft-section" value={draft.roofSection} onChange={(event) => onChange({ ...draft, roofSection: event.target.value })} placeholder="Dakvlak 1" />
        </div>
      </div>
    )
  }
  const isNew = Boolean(draft.roofSection) && !ctx.sections.includes(draft.roofSection)
  return (
    <div className="choice-section">
      <div className="choice-title"><Icon name="roof" size={19} /> Dakvlak <span>*</span></div>
      <ChipGroup options={isNew ? [...ctx.sections, draft.roofSection] : ctx.sections} value={draft.roofSection} onChange={(roofSection) => onChange({ ...draft, roofSection })} />
      {isNew && <div className="field-note">“{draft.roofSection}” is nieuw en wordt aan het project toegevoegd.</div>}
      {!draft.roofSection && <div className="field-note">Kies het dakvlak waar het gebrek zit.</div>}
    </div>
  )
}

function TypeField({ draft, onChange, ctx }: PickProps) {
  return (
    <div className="choice-section">
      <div className="choice-title"><Icon name="warning" size={19} /> Type gebrek <span>*</span></div>
      {ctx.unknownType && !draft.type && (
        <div className="unknown-type" role="alert">
          <strong>Onbekend type: ‘{ctx.unknownType}’</strong>
          <div className="unknown-actions">
            <button type="button" onClick={ctx.onAddUnknown}>Toevoegen aan lijst</button>
            <button type="button" onClick={ctx.onDismissUnknown}>Kies uit lijst</button>
          </div>
        </div>
      )}
      <ChipGroup options={typeOptions(draft.category, ctx.customTypes)} value={draft.type} onChange={(type) => onChange({ ...draft, type })} />
    </div>
  )
}

function MaterialPick({ draft, onChange }: Omit<PickProps, 'ctx'>) {
  return (
    <div className="choice-section">
      <div className="choice-title"><Icon name="material" size={19} /> Materiaal</div>
      <ChipGroup options={categoryOf(draft.category).materials} value={draft.material} onChange={(material) => onChange({ ...draft, material })} />
    </div>
  )
}

function BrandPick({ draft, onChange }: Omit<PickProps, 'ctx'>) {
  return (
    <div className="choice-section">
      <div className="choice-title">Merk</div>
      <ChipGroup options={categoryOf(draft.category).brands} value={draft.brand} onChange={(brand) => onChange({ ...draft, brand })} />
    </div>
  )
}

function DraftFields({ draft, onChange, ctx }: PickProps) {
  const set = (patch: Partial<Draft>) => onChange({ ...draft, ...patch })
  return (
    <>
      <CategoryPick draft={draft} onChange={onChange} ctx={ctx} />
      <SectionPick draft={draft} onChange={onChange} ctx={ctx} />
      <TypeField draft={draft} onChange={onChange} ctx={ctx} />
      <MaterialPick draft={draft} onChange={onChange} />
      <BrandPick draft={draft} onChange={onChange} />
      <div className="choice-section">
        <label className="choice-title" htmlFor="draft-size"><Icon name="ruler" size={19} /> Maat <span>*</span></label>
        <div className="measure-row">
          <div className="measure-input">
            <input id="draft-size" value={draft.size} onChange={(event) => set({ size: event.target.value })} inputMode="decimal" placeholder="0,0" />
            <span>{draft.unit}</span>
          </div>
          <div className="unit-picker">
            {UNITS.map((item) => <button key={item} className={draft.unit === item ? 'selected' : ''} onClick={() => set({ unit: item })}>{item}</button>)}
          </div>
        </div>
      </div>
      <div className="choice-section">
        <label className="choice-title" htmlFor="draft-count">Aantal</label>
        <div className="measure-input">
          <input id="draft-count" value={draft.count} onChange={(event) => set({ count: event.target.value.replace(/\D/g, '') })} inputMode="numeric" />
          <span>st</span>
        </div>
      </div>
    </>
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
}) {
  const todayIso = toISODate(new Date())
  const monday = addDays(startOfWeek(new Date()), weekOffset * 7)
  const days = DAY_NAMES.map((_, index) => addDays(monday, index))
  const projectOf = (id: string) => projects.find((project) => project.id === id)

  return (
    <div className="screen-content agenda">
      <div className="agenda-source"><Icon name="clock" size={15} /> Lokale agenda (PCA-koppeling in onderzoek)</div>
      <div className="agenda-head">
        <SectionTitle eyebrow={`Week ${isoWeekNumber(monday)}`} title="Agenda" intro={`${shortDate(days[0])} – ${shortDate(days[4])}`} />
        <button className="action-button primary agenda-new" onClick={onNewProject}>+ Nieuw project</button>
      </div>
      <div className="week-nav">
        <button onClick={() => onWeek(weekOffset - 1)} aria-label="Vorige week">‹</button>
        <button className="today" onClick={() => onWeek(0)} disabled={weekOffset === 0}>Vandaag</button>
        <button onClick={() => onWeek(weekOffset + 1)} aria-label="Volgende week">›</button>
      </div>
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

function ProjectForm({ draft, onChange }: { draft: ProjectDraft; onChange: (draft: ProjectDraft) => void }) {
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
      {field('roofType', 'Daktype', { list: 'roof-types' })}
      <datalist id="roof-types">{ROOF_TYPES.map((type) => <option key={type} value={type} />)}</datalist>
      {field('area', 'Oppervlakte (m²)', { inputMode: 'decimal' })}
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
}: {
  project: Project
  defects: Defect[]
  safety: Record<string, boolean>
  onToggleSafety: (item: string) => void
  onUpdate: (id: string, fields: ProjectFields) => void
  onSections: (id: string, sections: RoofSection[]) => void
  onPlan: () => void
  onStart: () => void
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
              <div className="project-defect" key={defect.id}>
                <strong>{defect.type}</strong>
                <span>{defect.category} · {defect.material || 'Materiaal onbekend'} · {fmtSize(defect)}</span>
                <b>{defect.status}</b>
              </div>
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
    </div>
  )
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
        <span><Icon name="roof" size={22} /></span>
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
            <div><strong>{defect.type}</strong><small>{defect.roofSection} · {fmtSize(defect)}</small></div>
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
  const [history, setHistory] = useState<Screen[]>([])
  const [toast, setToast] = useState('')
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null)
  const [projects, setProjects] = useState<Project[]>(projectsLoad.projects)
  const [projectDraft, setProjectDraft] = useState<ProjectDraft>(EMPTY_PROJECT_DRAFT)
  const [appointments, setAppointments] = useState<Appointment[]>([])
  const [weekOffset, setWeekOffset] = useState(0)
  const [editor, setEditor] = useState<EditorInit | null>(null)
  const [voiceMode, setVoiceMode] = useState<'defect' | 'project'>('defect')
  const [customTypes, setCustomTypes] = useState<CustomTypes>(() => loadObject<CustomTypes>(CUSTOM_TYPES_KEY, {}))
  const [unknownType, setUnknownType] = useState('')
  const [looseLocation, setLooseLocation] = useState<LocationFields>(() => loadObject<LocationFields>(LOCATION_KEY, EMPTY_LOCATION))
  const [activeInspectionId, setActiveInspectionId] = useState<string | null>(null)
  const [completedInspections, setCompletedInspections] = useState<string[]>(() => loadStored<string[]>(COMPLETED_KEY, []))
  const [defects, setDefects] = useState<Defect[]>(loadDefects)
  const [safety, setSafety] = useState<Record<string, boolean>>({ Helm: false, Harnas: false, Ladder: false })
  const [draft, setDraft] = useState<Draft>(EMPTY_DRAFT)
  const [draftPhoto, setDraftPhoto] = useState<string | null>(null)
  const [transcript, setTranscript] = useState('')
  const [speechNote, setSpeechNote] = useState('')
  const [recording, setRecording] = useState(false)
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

  useEffect(() => {
    if (!saveStored(DEFECTS_KEY, defects)) showToast('Opslaan mislukt: opslag is vol')
  }, [defects])

  useEffect(() => {
    if (!saveStored(PROJECTS_KEY, projects)) showToast('Opslaan mislukt: opslag is vol')
  }, [projects])

  const refreshAgenda = async () => setAppointments(await getAppointments())

  useEffect(() => {
    void (async () => {
      try {
        if (projectsLoad.seeded) for (const appointment of seedAppointments()) await saveAppointment(appointment)
        await refreshAgenda()
      } catch { /* agenda unavailable: show an empty agenda */ }
    })()
  }, [])

  useEffect(() => {
    saveStored(CUSTOM_TYPES_KEY, customTypes)
  }, [customTypes])

  useEffect(() => {
    saveStored(LOCATION_KEY, looseLocation)
  }, [looseLocation])

  useEffect(() => {
    saveStored(COMPLETED_KEY, completedInspections)
  }, [completedInspections])

  const resetDraft = () => {
    setUnknownType('')
    setDraft({ ...EMPTY_DRAFT, roofSection: defaultSection() })
    setDraftPhoto(null)
    setTranscript('')
    setSpeechNote('')
    setSeconds(0)
  }

  const navigate = (next: Screen) => {
    const flowOf = (s: Screen) => (/^[def]-/.test(s) ? s[0] : 'x')
    const entry: Partial<Record<Screen, string>> = { 'd-defect': 'd', 'e-record': 'e', 'f-camera': 'f' }
    if (entry[next] && flowOf(screen) !== entry[next]) {
      resetDraft()
      if (next === 'e-record') setVoiceMode('defect')
    }
    setHistory((current) => [...current, screen])
    setScreen(next)
  }

  const replace = (next: Screen) => setScreen(next)

  const goBack = () => {
    const previous = history.at(-1) ?? 'home'
    setHistory((current) => current.slice(0, -1))
    setScreen(previous)
  }

  const goHome = () => {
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

  const goTab = (target: Screen) => {
    if (target === 'd-defect') resetDraft()
    if (target !== 'd-defect') setActiveInspectionId(null)
    setHistory(['home'])
    setScreen(target)
  }

  const finish = (message: string) => {
    if (activeInspectionId) {
      setCompletedInspections((current) => current.includes(activeInspectionId) ? current : [...current, activeInspectionId])
    }
    setActiveInspectionId(null)
    goHome()
    showToast(message)
  }

  const activeInspection = projects.find((project) => project.id === activeInspectionId)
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

  const addUnknownType = () => {
    const label = unknownType.charAt(0).toUpperCase() + unknownType.slice(1)
    const existing = typeOptions(draft.category, customTypes).find((option) => option.toLowerCase() === label.toLowerCase())
    if (!existing) setCustomTypes((current) => ({ ...current, [draft.category]: [...(current[draft.category] ?? []), label] }))
    setDraft((current) => ({ ...current, type: existing ?? label }))
    setUnknownType('')
  }

  const fieldCtx: FieldCtx = { sections: sectionNames, customTypes, unknownType, onAddUnknown: addUnknownType, onDismissUnknown: () => setUnknownType('') }

  const updateProject = (id: string, fields: ProjectFields) =>
    setProjects((current) => current.map((project) => (project.id === id ? { ...project, ...fields, name: fields.name || project.name } : project)))

  const newProject = () => {
    setProjectDraft(EMPTY_PROJECT_DRAFT)
    navigate('project-new')
  }

  const startProjectVoice = () => {
    navigate('e-record')
    setVoiceMode('project')
  }

  const saveProject = () => {
    const project: Project = { id: newId(), ...draftToProjectFields(projectDraft), roofSections: [{ id: newId(), name: 'Dakvlak 1' }], createdAt: new Date().toISOString() }
    setProjects((current) => [project, ...current])
    setProjectDraft(EMPTY_PROJECT_DRAFT)
    setTranscript('')
    setSelectedProjectId(project.id)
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

  const joinText = (a: string, b: string) => [a.trim(), b.trim()].filter(Boolean).join(' ')

  const stopTimer = () => {
    if (timerRef.current) window.clearInterval(timerRef.current)
    timerRef.current = null
  }

  const createRecognition = () => {
    const rec = new SpeechRec()
    rec.lang = 'nl-NL'
    rec.continuous = true
    rec.interimResults = true
    rec.onresult = (e: any) => { // eslint-disable-line @typescript-eslint/no-explicit-any
      if (!isRecordingRef.current) return
      let text = ''
      for (let i = 0; i < e.results.length; i++) text += e.results[i][0].transcript + ' '
      sessionRef.current = text.trim()
      setTranscript(joinText(committedRef.current, sessionRef.current))
    }
    rec.onerror = (e: any) => { // eslint-disable-line @typescript-eslint/no-explicit-any
      if (e.error === 'no-speech' || e.error === 'aborted') return
      setSpeechNote(`Fout: ${e.error}${e.message ? ` (${e.message})` : ''}`)
      isRecordingRef.current = false
      setRecording(false)
      stopTimer()
    }
    rec.onend = () => {
      if (!isRecordingRef.current) return
      // Safari ends the session after a short pause: keep the text and restart right away.
      committedRef.current = joinText(committedRef.current, sessionRef.current)
      sessionRef.current = ''
      try {
        rec.start()
      } catch {
        try {
          recognitionRef.current = createRecognition()
          recognitionRef.current.start()
        } catch (err) {
          setSpeechNote(`Fout: kon niet opnieuw starten (${String(err)})`)
          isRecordingRef.current = false
          setRecording(false)
          stopTimer()
        }
      }
    }
    return rec
  }

  const cancelRecording = () => {
    isRecordingRef.current = false
    setRecording(false)
    stopTimer()
    try { recognitionRef.current?.abort() } catch { /* ignore */ }
  }

  const toggleRecording = () => {
    if (!SpeechRec) return
    if (isRecordingRef.current) {
      const text = joinText(committedRef.current, sessionRef.current)
      isRecordingRef.current = false
      setRecording(false)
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
    committedRef.current = transcript.trim()
    sessionRef.current = ''
    isRecordingRef.current = true
    recognitionRef.current = createRecognition()
    try {
      recognitionRef.current.start()
    } catch (err) {
      isRecordingRef.current = false
      setSpeechNote(`Fout: ${String(err)}`)
      return
    }
    setSeconds(0)
    setRecording(true)
    timerRef.current = window.setInterval(() => setSeconds((value) => value + 0.1), 100)
  }

  useEffect(() => {
    if (screen !== 'e-record' && isRecordingRef.current) cancelRecording()
  }, [screen])

  const onPhotoChosen = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    try {
      const photo = await resizeImage(file, 800)
      setDraftPhoto(photo)
      setDraft({ ...AI_SUGGESTION, roofSection: defaultSection() })
      setUnknownType('')
      navigate('f-loading')
    } catch {
      showToast('Foto laden mislukt, probeer opnieuw')
    }
  }

  const draftValid = Boolean(draft.type && draft.roofSection.trim() && parseNum(draft.size) > 0)

  const saveDefect = (source: Defect['source']) => {
    const defect: Defect = {
      id: newId(),
      projectId: activeInspection?.id ?? null,
      projectName: activeInspection?.name ?? (looseLocation.projectName || 'Geen project'),
      location,
      category: draft.category,
      roofSection: draft.roofSection.trim(),
      material: draft.material,
      type: draft.type,
      size: parseNum(draft.size),
      unit: draft.unit,
      brand: draft.brand,
      count: Math.max(1, parseInt(draft.count, 10) || 1),
      status: 'Te controleren',
      photo: source === 'foto' ? (draftPhoto ?? undefined) : undefined,
      source,
      createdAt: new Date().toISOString(),
    }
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
    'project-detail': 'Project',
    'project-new': 'Nieuw project',
    'project-check': 'Controle project',
    'planning-method': 'Start inspectie',
    'd-inspection': 'Vaste velden',
    'd-defect': 'Nieuw gebrek',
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

  const sizeStep = (delta: number) =>
    setDraft((current) => ({ ...current, size: fmtNum(Math.max(0, Number((parseNum(current.size) + delta).toFixed(1)))) }))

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
      { title: 'Vaste velden', sub: 'Snel registreren', icon: 'list', target: deviceMode === 'ipad' ? 'd-defect' : 'd-inspection', tone: 'd-green' },
      { title: 'Spraak', sub: 'Vertel wat je ziet', icon: 'mic', target: 'e-record', tone: 'e-petrol' },
      { title: 'Foto', sub: 'Camera + suggestie', icon: 'camera', target: 'f-camera', tone: 'f-yellow' },
    ]
    content = (
      <div className="home-screen">
        <div className="brand-row">
          <div className="brand-mark"><Icon name="roof" size={24} /></div>
          <div>
            <div className="brand-name">RooFlow</div>
            <div className="brand-sub">Schadenberg Dakwerken</div>
          </div>
          <DeviceToggle value={deviceMode} onChange={setDeviceMode} />
          <button className="icon-button logout-button" onClick={logout} aria-label="Uitloggen"><Icon name="logout" size={20} /></button>
        </div>
        <div className="home-heading">
          <div className="eyebrow">Prototype oplossingen</div>
          <div className="hero-title">Goedemorgen,<br />{session?.firstName}</div>
          <div className="page-intro">Hoe wil je vandaag inspecteren?</div>
        </div>
        <div className="tile-grid">
          {tiles.map((tile) => (
            <button key={tile.title} className={`solution-tile ${tile.tone}`} onClick={() => { setActiveInspectionId(null); navigate(tile.target) }}>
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
        <button className="today-card" onClick={() => { setActiveInspectionId(null); navigate('d-office') }}>
          <div className="today-icon"><Icon name="list" size={22} /></div>
          <div>
            <div className="small-label">Kantoorweergave</div>
            <div className="today-title">{defects.length} {defects.length === 1 ? 'gebrek' : 'gebreken'} opgeslagen</div>
          </div>
          <Icon name="chevron" size={18} />
        </button>
        <div className="home-footer">RooFlow · Vas&amp;Co × Schadenberg Dakwerken</div>
      </div>
    )
  } else if (screen === 'planning') {
    content = (
      <AgendaView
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
        <ProjectForm draft={projectDraft} onChange={setProjectDraft} />
        {!projectDraft.name.trim() && <div className="required-note">Vul een projectnaam in.</div>}
        <Button icon="check" disabled={!projectDraft.name.trim()} onClick={saveProject}>Bevestig</Button>
        <Button variant="secondary" onClick={startProjectVoice}>Opnieuw inspreken</Button>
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
              <div className="defect-row" key={defect.id}>
                <div className="defect-number">{String(group.items.length - index).padStart(2, '0')}</div>
                <div><strong>{defect.type}</strong><span>{defect.material || 'Materiaal onbekend'} · {fmtSize(defect)}</span></div>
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
      </div>
    )
  } else if (screen === 'd-defect') {
    content = (
      <div className="screen-content">
        <SectionTitle eyebrow={activeInspection?.name ?? 'Geen project gekoppeld'} title="Type en maat" intro="Selecteer de vaste kenmerken van het gebrek." />
        {deviceMode === 'phone' && locationCard}
        <div className="step-line"><span className="active">1</span><i /><span>2</span><i /><span>3</span></div>
        <CategoryPick draft={draft} onChange={setDraft} ctx={fieldCtx} />
        <SectionPick draft={draft} onChange={setDraft} ctx={fieldCtx} />
        <MaterialPick draft={draft} onChange={setDraft} />
        <BrandPick draft={draft} onChange={setDraft} />
        <div className="d-detail-grid">
          <TypeField draft={draft} onChange={setDraft} ctx={fieldCtx} />
          <div className="choice-section">
            <div className="choice-title"><Icon name="ruler" size={19} /> Maat <span>*</span></div>
            <div className="measure-row">
              <div className="stepper">
                <button onClick={() => sizeStep(-0.1)} aria-label="Maat verlagen">−</button>
                <strong>{parseNum(draft.size).toFixed(1).replace('.', ',')}</strong>
                <button onClick={() => sizeStep(0.1)} aria-label="Maat verhogen">+</button>
              </div>
              <div className="unit-picker">
                {UNITS.map((item) => <button key={item} className={draft.unit === item ? 'selected' : ''} onClick={() => setDraft({ ...draft, unit: item })}>{item}</button>)}
              </div>
            </div>
          </div>
        </div>
        {!draftValid && <div className="required-note">Vul dakvlak, type en een maat groter dan 0 in.</div>}
        <Button disabled={!draftValid} onClick={() => saveDefect('vast')}>Volgende</Button>
      </div>
    )
  } else if (screen === 'd-office') {
    const total = defects.length
    const checked = defects.filter((defect) => defect.status !== 'Te controleren').length
    const canFinish = activeInspection && !completedInspections.includes(activeInspection.id)
    const exportButton = <Button variant="dark" icon="send" onClick={exportBaudex} disabled={total === 0}>Export naar Baudex</Button>
    const thumb = (defect: Defect) => defect.photo ? <img className="office-thumb" src={defect.photo} alt={`Foto ${defect.type}`} /> : <span className="office-thumb empty"><Icon name="camera" size={16} /></span>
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
            <div className="office-table-head"><span>Foto</span><span>Categorie</span><span>Type</span><span>Materiaal</span><span>Maat</span><span>Merk</span><span>Aantal</span><span>Status</span></div>
            {groupDefects(defects, projectLabel).map((group) => (
              <div className="office-group" key={group.key}>
                <div className="office-group-head"><strong>{group.project}</strong><span>{group.section}</span><small>{group.items.length} {group.items.length === 1 ? 'gebrek' : 'gebreken'}</small></div>
                {group.items.map((defect) => (
                  <div className="office-table-row" key={defect.id}>
                    {thumb(defect)}
                    <span>{defect.category}</span>
                    <span>{defect.type}</span>
                    <span>{defect.material || '—'}</span>
                    <span>{fmtSize(defect)}</span>
                    <span>{defect.brand || '—'}</span>
                    <span>{defect.count}</span>
                    <button className={`status-button ${statusClass(defect.status)}`} onClick={() => cycleStatus(defect.id)}>{defect.status}</button>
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
                    {defect.photo ? thumb(defect) : <div className="office-index">{String(group.items.length - index).padStart(2, '0')}</div>}
                    <div className="office-copy"><small>{defect.category}</small><strong>{defect.type}</strong><span>{defect.material || 'Materiaal onbekend'} · {fmtSize(defect)}{defect.brand ? ` · ${defect.brand}` : ''}</span></div>
                    <button className={`status-button ${statusClass(defect.status)}`} onClick={() => cycleStatus(defect.id)}>{defect.status}</button>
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
          <button className="mic-button" onClick={toggleRecording} aria-pressed={recording} aria-label={recording ? 'Tik om te stoppen' : 'Tik om te starten'}>
            <Icon name="mic" size={38} /><span />
          </button>
          <div className="hold-label">{recording ? 'Tik om te stoppen' : 'Tik om te starten'}</div>
          <div className="speech-status" aria-live="polite">
            <strong>{recording ? 'Luisteren…' : 'Niet aan het opnemen'}</strong>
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
    const live = parseSpeech(transcript, sectionNames)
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
                <div><span>Type</span><strong>{live.type || (live.unknownType ? `? ${live.unknownType}` : '—')}</strong></div>
                <div><span>Materiaal</span><strong>{live.material || '—'}</strong></div>
                <div><span>Maat</span><strong>{live.size ? `${live.size} ${live.unit}` : '—'}</strong></div>
                <div><span>Merk</span><strong>{live.brand || '—'}</strong></div>
                <div><span>Aantal</span><strong>{live.count || '—'}</strong></div>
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
      ? Object.entries(parseProjectSpeech(transcript)).filter(([key, value]) => ['client', 'address', 'roofType', 'area', 'contact', 'phone'].includes(key) && value).length
      : Object.entries(parseSpeech(transcript, sectionNames)).filter(([key, value]) => ['roofSection', 'type', 'material', 'size', 'brand', 'count', 'unknownType'].includes(key) && value).length
    content = (
      <div className="screen-content">
        <SectionTitle eyebrow="Automatisch uitgeschreven" title="Transcriptie" intro="Controleer de tekst en pas hem aan waar nodig." />
        <div className="transcript-card">
          <div className="quote-mark">“</div>
          <textarea className="transcript-edit" rows={6} value={transcript} onChange={(event) => setTranscript(event.target.value)} placeholder="Geen tekst herkend. Typ hier wat je ziet." aria-label="Transcriptie bewerken" />
        </div>
        <div className="detected"><Icon name="sparkles" size={17} /> {found} {found === 1 ? 'veld' : 'velden'} herkend</div>
        <div className="button-stack">
          <Button disabled={!transcript.trim()} onClick={() => {
            if (voiceMode === 'project') {
              setProjectDraft(parseProjectSpeech(transcript))
              navigate('project-check')
            } else {
              const { unknownType: unknown, ...parsed } = parseSpeech(transcript, sectionNames)
              setUnknownType(unknown)
              setDraft({ ...parsed, count: parsed.count || '1', roofSection: parsed.roofSection || defaultSection() })
              navigate('e-check')
            }
          }}>Velden invullen</Button>
          <Button variant="secondary" onClick={() => { setTranscript(''); setSeconds(0); navigate('e-record') }}>Opnieuw</Button>
        </div>
      </div>
    )
  } else if (screen === 'e-check') {
    content = (
      <div className="screen-content">
        <SectionTitle eyebrow="Controle" title="Klopt dit zo?" intro="Pas de herkende velden aan als dat nodig is." />
        {deviceMode === 'phone' && locationCard}
        <DraftFields draft={draft} onChange={setDraft} ctx={fieldCtx} />
        {!draftValid && <div className="required-note">Vul dakvlak, type en een maat groter dan 0 in.</div>}
        <Button onClick={() => saveDefect('spraak')} icon="check" disabled={!draftValid}>Bevestig</Button>
        <Button variant="secondary" onClick={() => navigate('e-record')}>Opnieuw</Button>
      </div>
    )
  } else if (screen === 'f-camera') {
    const camera = (
      <div className="camera-screen">
        <img src={PHOTO} alt="Voorbeeld van een scheur in een buitenmuur" />
        {activeInspection && <div className="camera-location"><Icon name="pin" size={14} /> {activeInspection.name}</div>}
        <div className="camera-guide"><span /><span /><span /><span /></div>
        <div className="camera-hint">Tik op de sluiter om de camera te openen</div>
        <div className="camera-controls single">
          <label className="shutter" aria-label="Maak foto">
            <input className="sr-only" type="file" accept="image/*" capture="environment" onChange={onPhotoChosen} />
            <span />
          </label>
        </div>
      </div>
    )
    content = deviceMode === 'ipad' ? (
      <div className="photo-ipad">
        <div className="ipad-camera-panel">{camera}</div>
        <div className="ipad-ai-panel">
          <SectionTitle eyebrow={activeInspection ? `${activeInspection.name} · Foto` : 'Foto'} title="Maak een foto" intro="Zorg dat het gebrek scherp en volledig in beeld staat." />
          <div className="ai-waiting"><span><Icon name="sparkles" size={28} /></span><strong>Klaar voor foto</strong><p>Na de foto verschijnt hier een AI-suggestie (voorbeeld) die je zelf bevestigt of aanpast.</p></div>
        </div>
      </div>
    ) : camera
  } else if (screen === 'f-result') {
    const resultDetails = <>
      <SectionTitle eyebrow={activeInspection ? `${activeInspection.name} · Foto` : 'Foto'} title="AI-suggestie" intro="Dit is een voorbeeldwaarde. Bevestig of pas hem aan." />
      <div className="ai-card">
        <div className="ai-heading"><span><Icon name="sparkles" size={18} /></span><div><small>Suggestie</small><strong>{AI_SUGGESTION.type}</strong></div><b>Voorbeeld</b></div>
        <div className="ai-grid"><div><span>Materiaal</span><strong>{AI_SUGGESTION.material}</strong></div><div><span>Geschatte maat</span><strong>{AI_SUGGESTION.size} {AI_SUGGESTION.unit}</strong></div></div>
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
        <DraftFields draft={draft} onChange={setDraft} ctx={fieldCtx} />
        {!draftValid && <div className="required-note">Vul dakvlak, type en een maat groter dan 0 in.</div>}
        <Button onClick={() => saveDefect('foto')} icon="check" disabled={!draftValid}>Opslaan</Button>
      </div>
    )
  }

  const isPlanningScreen = /^(planning|project)/.test(screen) || (voiceMode === 'project' && screen.startsWith('e-'))

  if (!supabaseConfigured) {
    return (
      <main className={`app-shell mode-${deviceMode}`}>
        <div className={`phone device-${deviceMode}`}>
          <div className="login-screen">
            <div className="brand-row">
              <div className="brand-mark"><Icon name="roof" size={24} /></div>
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
        <div className={`phone device-${deviceMode}`}><div className="login-screen"><div className="page-intro">Laden…</div></div></div>
      </main>
    )
  }

  if (!session) {
    return (
      <main className={`app-shell mode-${deviceMode}`}>
        <div className={`phone device-${deviceMode}`}>
          <LoginScreen view={deviceMode} onViewChange={setDeviceMode} />
        </div>
      </main>
    )
  }

  const tabs: { label: string; icon: IconName; target: Screen; active: boolean }[] = [
    { label: 'Planning', icon: 'building', target: 'planning', active: isPlanningScreen },
    { label: 'Nieuw gebrek', icon: 'plus', target: 'd-defect', active: !isPlanningScreen && /^[def]-/.test(screen) && screen !== 'd-office' },
    { label: 'Kantoor', icon: 'list', target: 'd-office', active: screen === 'd-office' },
  ]

  return (
    <main className={`app-shell mode-${deviceMode}`}>
      <div className={`phone device-${deviceMode} ${isMobile ? 'has-tabbar' : ''}`}>
        {screen !== 'home' && deviceMode === 'ipad' && !isPlanningScreen && <IpadSidebar screen={screen} activeInspection={activeInspection} defects={defects} user={session} location={location} onLocationChange={setLooseLocation} onNavigate={(next) => next === 'home' ? goHome() : navigate(next)} />}
        <div className={screen !== 'home' && deviceMode === 'ipad' && !isPlanningScreen ? 'ipad-workspace' : 'screen-frame'}>
          {screen !== 'home' && <Header onBack={goBack} onHome={goHome} onLogout={logout} label={titleByScreen[screen] ?? ''} user={`${session.name} · ${session.role}`} />}
          <div className="screen-slide" key={screen}>{content}</div>
        </div>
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
      <div className="photo-credit">RooFlow · Vas&amp;Co × Schadenberg Dakwerken · Foto door Lallaoke via Unsplash</div>
    </main>
  )
}

export default App
