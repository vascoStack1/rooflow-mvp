// Agenda storage. Everything the app needs from an agenda goes through the functions below,
// so the localStorage implementation can later be swapped for a PCA integration
// without touching the UI. All functions are async for that reason.

export type Appointment = {
  id: string
  projectId: string
  /** Local calendar date, YYYY-MM-DD */
  date: string
  /** Local time, HH:MM */
  time: string
}

const AGENDA_KEY = 'rooflow.agenda.v1'

function readAll(): Appointment[] {
  try {
    const raw = localStorage.getItem(AGENDA_KEY)
    const value = raw ? JSON.parse(raw) : []
    return Array.isArray(value) ? (value as Appointment[]) : []
  } catch {
    return []
  }
}

function writeAll(list: Appointment[]): void {
  try {
    localStorage.setItem(AGENDA_KEY, JSON.stringify(list))
  } catch {
    throw new Error('Agenda opslaan mislukt: opslag is vol')
  }
}

const byDateTime = (a: Appointment, b: Appointment) => (a.date + a.time).localeCompare(b.date + b.time)

/** All appointments, optionally limited to a date range (inclusive, YYYY-MM-DD), sorted by date and time. */
export async function getAppointments(range?: { from: string; to: string }): Promise<Appointment[]> {
  const list = readAll().filter((a) => !range || (a.date >= range.from && a.date <= range.to))
  return list.sort(byDateTime)
}

/** Creates the appointment, or replaces the one with the same id (this is also how an appointment is moved). */
export async function saveAppointment(appointment: Appointment): Promise<Appointment> {
  const list = readAll()
  const index = list.findIndex((a) => a.id === appointment.id)
  if (index >= 0) list[index] = appointment
  else list.push(appointment)
  writeAll(list)
  return appointment
}

export async function deleteAppointment(id: string): Promise<void> {
  writeAll(readAll().filter((a) => a.id !== id))
}

// Date helpers (local time, weeks start on Monday)

export const toISODate = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

export const parseISODate = (value: string) => {
  const [y, m, d] = value.split('-').map(Number)
  return new Date(y, (m || 1) - 1, d || 1)
}

export const addDays = (d: Date, days: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + days)

export const startOfWeek = (d: Date) => addDays(d, -((d.getDay() + 6) % 7))

export function isoWeekNumber(d: Date): number {
  const date = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()))
  const day = date.getUTCDay() || 7
  date.setUTCDate(date.getUTCDate() + 4 - day)
  const yearStart = new Date(Date.UTC(date.getUTCFullYear(), 0, 1))
  return Math.ceil(((date.getTime() - yearStart.getTime()) / 86400000 + 1) / 7)
}
