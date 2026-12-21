import type { ReportRange } from '@shared/schemas/report.schema'

// Periods are whole working days in the computer's local time, turned into the two
// instants the main process expects. A working day starts at `dayEndHour` (0 =
// midnight): a bar that closes at 2 a.m. uses 6, so 12:30 a.m. on Thursday is still
// Wednesday.

export type PeriodKey = 'today' | 'yesterday' | 'last7' | 'thisMonth' | 'lastMonth' | 'custom'

export const periodLabels: Record<PeriodKey, string> = {
  today: 'Hoy',
  yesterday: 'Ayer',
  last7: 'Últimos 7 días',
  thisMonth: 'Este mes',
  lastMonth: 'Mes pasado',
  custom: 'Otras fechas'
}

// When the working day that contains `date` started.
export function startOfDay(date: Date, dayEndHour: number): Date {
  const copy = new Date(date)
  copy.setHours(dayEndHour, 0, 0, 0)
  if (copy > date) copy.setDate(copy.getDate() - 1)
  return copy
}

function addDays(date: Date, days: number): Date {
  const copy = new Date(date)
  copy.setDate(copy.getDate() + days)
  return copy
}

function toRange(firstDay: Date, dayAfterLast: Date): ReportRange {
  return { from: firstDay.toISOString(), to: dayAfterLast.toISOString() }
}

export function presetRange(
  key: Exclude<PeriodKey, 'custom'>,
  now = new Date(),
  dayEndHour = 0
): ReportRange {
  const today = startOfDay(now, dayEndHour)
  const h = dayEndHour
  switch (key) {
    case 'today':
      return toRange(today, addDays(today, 1))
    case 'yesterday':
      return toRange(addDays(today, -1), today)
    case 'last7':
      return toRange(addDays(today, -6), addDays(today, 1))
    case 'thisMonth':
      return toRange(new Date(today.getFullYear(), today.getMonth(), 1, h), addDays(today, 1))
    case 'lastMonth':
      return toRange(
        new Date(today.getFullYear(), today.getMonth() - 1, 1, h),
        new Date(today.getFullYear(), today.getMonth(), 1, h)
      )
  }
}

// From <input type="date"> values ("2026-10-25"), both days included.
export function customRange(firstDay: string, lastDay: string, dayEndHour = 0): ReportRange | null {
  if (!firstDay || !lastDay) return null
  const [fy, fm, fd] = firstDay.split('-').map(Number)
  const [ly, lm, ld] = lastDay.split('-').map(Number)
  const from = new Date(fy, fm - 1, fd, dayEndHour)
  const to = addDays(new Date(ly, lm - 1, ld, dayEndHour), 1)
  return from < to ? toRange(from, to) : null
}

// "2026-10-25" for a date input.
export function toDateInput(date: Date): string {
  const pad = (n: number): string => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}
