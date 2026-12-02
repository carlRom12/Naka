import { normalizeLanguage, type Language } from '../../localization/language'
import { daysBetween, isCalendarDate, shiftMonths } from '../../lib/date/calendar'
import { dueDate, type Tracker } from './model'

export type Household = {
  name: string
  members: string[]
  me: string
  reserved: number
  target?: number
  reminderDays: number
  startOfWeek: 'monday' | 'sunday'
  paydayCycle: 'manual' | '15-30'
  haptics: boolean
  deviceNotifications?: boolean
  digestTime?: string
  language?: Language
}

export const defaultHousehold: Household = {
  name: '', members: [], me: '', reserved: 0, reminderDays: 1, startOfWeek: 'monday', paydayCycle: 'manual', haptics: false,
}

export function normalizeHousehold(input: Household): Household {
  const members = [...new Set(input.members.map(item => item.trim()).filter(Boolean))]
  if (input.name.trim().length > 80 || members.length > 20 || members.some(item => item.length > 40)) throw new RangeError('Check the household and member names.')
  if ([input.reserved, input.target ?? 0].some(amount => !Number.isFinite(amount) || amount < 0 || amount > 999999999)) throw new RangeError('Enter a valid peso amount.')
  if (!Number.isInteger(input.reminderDays) || input.reminderDays < 0 || input.reminderDays > 30) throw new RangeError('Choose a reminder lead time between 0 and 30 days.')
  if (input.digestTime && !/^([01]\d|2[0-3]):[0-5]\d$/.test(input.digestTime)) throw new RangeError('Choose a valid digest time.')
  return { ...input, language: normalizeLanguage(input.language), name: input.name.trim(), members, me: members.includes(input.me) ? input.me : '' }
}

const manilaTime = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Manila', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })

export function digestDue(now: number, time: string) {
  return manilaTime.format(now) >= time
}

export function trackerReminderReady(tracker: Tracker, today: string, now: number, lead: number) {
  if (tracker.archived) return false
  if (tracker.snoozedUntil) return Date.parse(tracker.snoozedUntil) <= now
  return tracker.remind === true && daysBetween(today, dueDate(tracker)) <= lead
}

export function resolvePayday(today: string, household: Household, manual?: string) {
  if (household.paydayCycle === 'manual') return manual
  const month = today.slice(0, 7)
  const middle = `${month}-15`
  const late = `${month}-30`
  if (today <= middle) return middle
  if (isCalendarDate(late) && today <= late) return late
  if (!isCalendarDate(late)) {
    const end = isCalendarDate(`${month}-29`) ? `${month}-29` : `${month}-28`
    if (today <= end) return end
  }
  try { return shiftMonths(middle, 1) } catch { return undefined }
}

export function initials(name: string) {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map(part => part[0]).join('').toLocaleUpperCase()
}

