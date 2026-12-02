const day = 86_400_000
const manilaCalendar = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Manila', calendar: 'gregory', year: 'numeric', month: '2-digit', day: '2-digit' })

export function manilaToday(instant: Date = new Date()) {
  const parts = Object.fromEntries(manilaCalendar.formatToParts(instant).map(({ type, value }) => [type, value]))
  return `${parts.year.padStart(4, '0')}-${parts.month}-${parts.day}`
}

export function isCalendarDate(value: string) {
  if (!/^(?!0000)\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const time = Date.parse(value)
  return Number.isFinite(time) && new Date(time).toISOString().slice(0, 10) === value
}

function calendarMillis(date: string) {
  if (!isCalendarDate(date)) throw new RangeError('Invalid calendar date.')
  return Date.parse(date)
}

export function shiftDate(date: string, days: number) {
  if (!Number.isSafeInteger(days)) throw new RangeError('Invalid day offset.')
  const result = new Date(calendarMillis(date) + days * day).toISOString().split('T')[0]
  if (!isCalendarDate(result)) throw new RangeError('Calendar date is out of range.')
  return result
}

export function daysBetween(from: string, to: string) {
  return (calendarMillis(to) - calendarMillis(from)) / day
}

export function startOfCalendarWeek(date: string, start: 'monday' | 'sunday') {
  const weekday = new Date(calendarMillis(date)).getUTCDay()
  const offset = (weekday - (start === 'monday' ? 1 : 0) + 7) % 7
  return shiftDate(date, -Math.min(offset, daysBetween('0001-01-01', date)))
}

export function shiftMonths(anchor: string, months: number) {
  if (!Number.isSafeInteger(months)) throw new RangeError('Invalid month offset.')
  const date = new Date(calendarMillis(anchor))
  const originalDay = date.getUTCDate()
  date.setUTCDate(1)
  date.setUTCMonth(date.getUTCMonth() + months + 1, 0)
  date.setUTCDate(Math.min(originalDay, date.getUTCDate()))
  const result = date.toISOString().split('T')[0]
  if (!isCalendarDate(result)) throw new RangeError('Calendar date is out of range.')
  return result
}

export function displayDate(date: string, options: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric' }, locale = 'en-PH') {
  return new Intl.DateTimeFormat(locale, { ...options, timeZone: 'UTC' }).format(calendarMillis(date))
}

