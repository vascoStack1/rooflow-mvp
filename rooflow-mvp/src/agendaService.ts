// Agenda storage. Everything the app needs from an agenda goes through the functions below,
// so the storage can later be swapped for a PCA integration without touching the UI.
// For now they use the shared database layer (src/lib/db.ts).
import * as db from './lib/db'

export type Appointment = {
  id: string
  projectId: string
  /** Local calendar date, YYYY-MM-DD */
  date: string
  /** Local time, HH:MM */
  time: string
}

/** All appointments, optionally limited to a date range (inclusive, YYYY-MM-DD), sorted by date and time. */
export const getAppointments = (range?: { from: string; to: string }): Promise<Appointment[]> => db.listAppointments(range)

/** Creates the appointment, or replaces the one with the same id (this is also how an appointment is moved). */
export const saveAppointment = (appointment: Appointment): Promise<Appointment> => db.saveAppointment(appointment)

export const deleteAppointment = (id: string): Promise<void> => db.deleteAppointment(id)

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
