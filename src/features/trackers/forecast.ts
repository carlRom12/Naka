import { daysBetween, shiftDate } from '../../lib/date/calendar'
import { dueDate, type FixedSchedule, type Tracker } from './model'

function occurrenceDate(schedule: FixedSchedule, occurrence: number) {
  return dueDate({ schedule: { ...schedule, occurrence } })
}

function firstAfter(schedule: FixedSchedule, date: string) {
  let low = schedule.occurrence
  const next = occurrenceDate(schedule, low)
  let high = low + Math.max(0, daysBetween(next, date) + 1)
  while (low < high) {
    const mid = Math.floor((low + high) / 2)
    let later: boolean
    try { later = occurrenceDate(schedule, mid) > date } catch (error) {
      if (!(error instanceof RangeError)) throw error
      later = true
    }
    if (later) high = mid
    else low = mid + 1
  }
  return low
}

export function countThrough(tracker: Tracker, end: string) {
  const schedule = tracker.schedule
  return schedule.mode === 'cycle'
    ? Number(dueDate(tracker) <= end)
    : firstAfter(schedule, end) - schedule.occurrence
}

export function forecastDates(tracker: Tracker, start: string, end: string): string[] {
  const schedule = tracker.schedule
  const date = dueDate(tracker)
  if (date > end) return []
  if (schedule.mode === 'cycle') return date >= start ? [date] : []
  if (start > end) return []
  // Find the first day in the window using the existing anchored recurrence.
  const first = date >= start ? schedule.occurrence : firstAfter(schedule, shiftDate(start, -1))
  const after = firstAfter(schedule, end)
  return Array.from({ length: Math.max(0, after - first) }, (_, index) => occurrenceDate(schedule, first + index))
}

