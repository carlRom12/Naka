import { z } from 'zod'
import { accountFieldLimits, advanceSchedule, categories, dueDate, matchesOccurrence, paymentMethods, sameSchedule, type Activity, type Schedule, type Tracker, type TrackingState } from '../../features/trackers/model'
import { isCalendarDate } from '../date/calendar'

const id = z.string().regex(/^[A-Za-z0-9_-]{1,128}$/)
const date = z.string().refine(isCalendarDate, 'Invalid calendar date')
const timestamp = z.iso.datetime().refine(value => Number.isFinite(Date.parse(value)), 'Invalid timestamp')
  .transform(value => new Date(value).toISOString())
const marker = z.enum(['power', 'water', 'gas', 'wifi', 'basket', 'home', 'person', 'tools', 'document'])
const name = z.string().trim().min(1).max(80)
const notes = z.string().max(300).optional()
const amount = z.number().min(0).max(999999999)
  .refine(value => Math.abs(value - Math.round(value * 100) / 100) < 1e-8, 'Expected up to two decimal places').optional()
const interval = z.int().min(1).max(3650)
const repeat = z.union([
  z.strictObject({ kind: z.enum(['weekly', 'monthly', 'quarterly', 'yearly']) }),
  z.strictObject({ kind: z.literal('custom'), days: interval }),
])
const schedule = z.discriminatedUnion('mode', [
  z.strictObject({ mode: z.literal('fixed'), anchor: date, occurrence: z.int().nonnegative(), repeat }),
  z.strictObject({ mode: z.literal('cycle'), lastDone: date, interval, sameDayCount: z.int().positive().optional() }),
]).refine(value => {
  try { return isCalendarDate(dueDate({ schedule: value })) } catch { return false }
}, 'Schedule falls outside the supported calendar')

const tracker = z.strictObject({
  id, name, marker, schedule, amount, notes, category: z.enum(categories), archived: z.boolean().optional(),
  account: z.strictObject({
    biller: z.string().max(accountFieldLimits.biller).optional(),
    nickname: z.string().max(accountFieldLimits.nickname).optional(),
    reference: z.string().max(accountFieldLimits.reference).optional(),
    number: z.string().max(accountFieldLimits.number).optional(),
    hotline: z.string().max(accountFieldLimits.hotline).optional(),
  }).optional(),
  snoozedUntil: timestamp.optional(),
  assignee: z.string().max(40).optional(),
  remind: z.boolean().optional(),
  variableAmount: z.boolean().optional(),
  autoDebit: z.boolean().optional(),
  lastCompletion: z.strictObject({ id, previousSchedule: schedule, previousSnooze: timestamp.optional() }).optional(),
})
const activity = z.strictObject({
  id, trackerId: id, name, marker, date, amount, notes, recordedAt: timestamp, scheduledDate: date, category: z.enum(categories).optional(),
  occurrenceSchedule: schedule.optional(),
  method: z.enum(paymentMethods).optional(),
  handler: z.string().max(40).optional(),
  receipt: z.string().max(80).optional(),
})
const backupSchema = z.strictObject({
  format: z.literal('naka-backup'), version: z.union([z.literal(1), z.literal(2)]), exportedAt: timestamp,
  trackers: z.array(tracker), activity: z.array(activity),
})

export function serializeBackup({ trackers, activity }: TrackingState, now = new Date()) {
  return JSON.stringify({ format: 'naka-backup', version: 2, exportedAt: now.toISOString(), trackers, activity }, null, 2)
}

export function parseBackup(source: string): TrackingState {
  let raw: unknown
  try { raw = JSON.parse(source) } catch { throw new Error('This file is not valid JSON.') }
  const result = backupSchema.safeParse(raw)
  if (!result.success) {
    const issue = result.error.issues[0]
    const field = issue?.path.join('.')
    throw new Error(field ? `Invalid NAKA backup field: ${field}.` : 'This file is not a supported NAKA backup.')
  }

  const { trackers, activity } = result.data
  const trackerIds = new Set(trackers.map(item => item.id))
  const records = new Map(activity.map(item => [item.id, item]))
  if (trackerIds.size !== trackers.length || records.size !== activity.length) throw new Error('The backup contains duplicate record IDs.')
  if (activity.some(item => !trackerIds.has(item.trackerId))) throw new Error('A completion refers to a missing tracker.')
  if (activity.some(item => item.occurrenceSchedule && (
    item.scheduledDate !== dueDate({ schedule: item.occurrenceSchedule }) ||
    (item.occurrenceSchedule.mode === 'cycle' && item.date < item.occurrenceSchedule.lastDone)))) {
    throw new Error('A completion has an invalid scheduled occurrence.')
  }

  for (const item of trackers) {
    const last = item.lastCompletion
    if (!last) continue
    const record = records.get(last.id)
    if (!record || !matchesOccurrence(record, item.id, last.previousSchedule)) {
      throw new Error('A tracker has an invalid undo record.')
    }
    const previous = last.previousSchedule
    const legacySameDay = !record.occurrenceSchedule && previous.mode === 'cycle' &&
      record.date === previous.lastDone && sameSchedule(previous, item.schedule)
    if ((!legacySameDay && !sameSchedule(advanceSchedule(previous, record.date), item.schedule)) ||
      (previous.mode === 'cycle' && record.date < previous.lastDone)) {
      throw new Error('A tracker has an inconsistent undo schedule.')
    }
  }
  return { trackers, activity }
}

export type ImportSummary = { trackers: number; updated: number; completions: number; skipped: number; duplicates: number; conflicts: number }

function sameRecurrence(a: Schedule, b: Schedule) {
  if (a.mode === 'cycle') return b.mode === 'cycle' && a.interval === b.interval
  return b.mode === 'fixed' && sameSchedule(a, { ...b, occurrence: a.occurrence })
}

function sameOccurrence(a: Activity, b: Activity) {
  if (a.trackerId !== b.trackerId || a.scheduledDate !== b.scheduledDate) return false
  const schedule = a.occurrenceSchedule ?? b.occurrenceSchedule
  return !schedule || matchesOccurrence(a.occurrenceSchedule ? b : a, a.trackerId, schedule)
}

function occurrenceEvidence(record: Activity, source: Tracker) {
  return record.occurrenceSchedule ?? (source.lastCompletion?.id === record.id ? source.lastCompletion.previousSchedule : undefined)
}

function canApply(record: Activity, evidence: Schedule | undefined, tracker: Tracker, source: Tracker) {
  const schedule = tracker.schedule
  if (record.id === tracker.lastCompletion?.id || record.scheduledDate !== dueDate(tracker)) return false
  if (schedule.mode === 'cycle' && record.date < schedule.lastDone) return false
  if (evidence) return sameSchedule(evidence, schedule)
  if (!sameRecurrence(schedule, source.schedule)) return false
  // Older backups only identify most occurrences by calendar date.
  return schedule.mode === 'fixed' ? record.scheduledDate < dueDate(source) :
    !schedule.sameDayCount && source.schedule.mode === 'cycle' && source.schedule.lastDone >= record.date
}

function isHistorical(record: Activity, evidence: Schedule | undefined, tracker: Tracker, source: Tracker) {
  const schedule = tracker.schedule
  if (record.id === tracker.lastCompletion?.id) return true
  if (evidence && !sameRecurrence(schedule, evidence)) return true
  if (schedule.mode === 'fixed') return record.scheduledDate < dueDate(tracker)
  if (record.date > schedule.lastDone) return false
  if (evidence?.mode === 'cycle') {
    return evidence.lastDone < schedule.lastDone || (evidence.lastDone === schedule.lastDone &&
      (evidence.sameDayCount ?? 0) < (schedule.sameDayCount ?? 0))
  }
  return record.scheduledDate !== dueDate(tracker) &&
    (sameRecurrence(schedule, source.schedule) || record.scheduledDate < dueDate(tracker))
}

export function mergeBackup(current: TrackingState, incoming: TrackingState): { state: TrackingState; result: ImportSummary } {
  const trackers = new Map(current.trackers.map(item => [item.id, item]))
  const records = new Map(current.activity.map(item => [item.id, item]))
  const activityByTracker = new Map<string, Activity[]>()
  for (const row of incoming.activity) {
    const group = activityByTracker.get(row.trackerId) ?? []
    group.push(row)
    activityByTracker.set(row.trackerId, group)
  }
  const byDate = new Map<string, Activity[]>()
  function remember(row: Activity) {
    const key = `${row.trackerId}:${row.scheduledDate}`
    const entries = byDate.get(key) ?? []
    entries.push(row)
    byDate.set(key, entries)
  }
  current.activity.forEach(remember)
  const result: ImportSummary = { trackers: 0, updated: 0, completions: 0, skipped: 0, duplicates: 0, conflicts: 0 }

  for (const source of incoming.trackers) {
    const local = trackers.get(source.id)
    let tracker = local ?? source
    const rows = (activityByTracker.get(source.id) ?? []).sort((a, b) => source.schedule.mode === 'fixed'
      ? a.scheduledDate.localeCompare(b.scheduledDate) : a.recordedAt.localeCompare(b.recordedAt))
    for (const row of rows) {
      const evidence = occurrenceEvidence(row, source)
      const candidate = evidence ? { ...row, occurrenceSchedule: evidence } : row
      const sameId = records.get(row.id)
      if (sameId && !sameOccurrence(sameId, candidate)) {
        result.conflicts++
        continue
      }
      const duplicate = sameId ?? byDate.get(`${row.trackerId}:${row.scheduledDate}`)?.find(item => sameOccurrence(item, candidate))
      const record = duplicate ?? row
      if (local && canApply(record, record.occurrenceSchedule ?? evidence, tracker, source)) {
        const next = advanceSchedule(tracker.schedule, record.date)
        try { dueDate({ schedule: next }) } catch {
          result.conflicts++
          continue
        }
        tracker = { ...tracker, schedule: next, lastCompletion: { id: record.id, previousSchedule: tracker.schedule } }
      } else if (!duplicate && !isHistorical(row, evidence, tracker, source)) {
        result.conflicts++
        continue
      }
      if (duplicate) result.duplicates++
      else {
        records.set(row.id, row)
        remember(candidate)
        result.completions++
      }
    }
    if (!local) {
      if (tracker.lastCompletion && records.get(tracker.lastCompletion.id)?.trackerId !== tracker.id) {
        tracker = { ...tracker, lastCompletion: undefined }
      }
      result.trackers++
    } else if (tracker !== local) result.updated++
    else if (!sameSchedule(local.schedule, source.schedule) && !sameRecurrence(local.schedule, source.schedule)) result.conflicts++
    trackers.set(source.id, tracker)
  }
  result.skipped = incoming.trackers.length + incoming.activity.length - result.trackers - result.updated - result.completions
  return { state: { trackers: [...trackers.values()], activity: [...records.values()] }, result }
}

