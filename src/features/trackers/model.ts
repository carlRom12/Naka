import { daysBetween, isCalendarDate, manilaToday, shiftDate, shiftMonths } from '../../lib/date/calendar'

export const categories = ['Bills', 'Household', 'Personal', 'Maintenance', 'Government and renewals', 'Subscriptions', 'Chores'] as const
export function isBillCategory(category?: string) { return category === 'Bills' || category === 'Subscriptions' }
export const minTrackingDate = '1900-01-01'
export type Category = typeof categories[number]
export type Marker = 'power' | 'water' | 'gas' | 'wifi' | 'basket' | 'home' | 'person' | 'tools' | 'document'
export type Repeat = { kind: 'weekly' | 'monthly' | 'quarterly' | 'yearly' } | { kind: 'custom'; days: number }

export type FixedSchedule = { mode: 'fixed'; anchor: string; occurrence: number; repeat: Repeat }
export type CycleSchedule = { mode: 'cycle'; lastDone: string; interval: number; sameDayCount?: number }
export type Schedule = FixedSchedule | CycleSchedule
export type AccountDetails = { biller?: string; nickname?: string; reference?: string; number?: string; hotline?: string }
export const accountFieldLimits = { biller: 80, nickname: 80, reference: 80, number: 80, hotline: 80 } as const

export type TrackerDraft = {
  name: string
  category: Category
  schedule: { mode: 'fixed'; date: string; repeat: Repeat } | CycleSchedule
  amount?: number
  notes?: string
  account?: AccountDetails
  assignee?: string
  remind?: boolean
  variableAmount?: boolean
  autoDebit?: boolean
}
export type Tracker = Omit<TrackerDraft, 'schedule'> & {
  id: string
  marker: Marker
  schedule: Schedule
  archived?: boolean
  snoozedUntil?: string
  lastCompletion?: { id: string; previousSchedule: Schedule; previousSnooze?: string }
}
export const paymentMethods = ['Cash', 'GCash', 'Maya', 'Auto-debit', 'Bank transfer', 'Other'] as const
export type CompletionDetails = { date: string; amount?: number; notes?: string; method?: typeof paymentMethods[number]; handler?: string; receipt?: string }
export type Activity = CompletionDetails & {
  id: string
  trackerId: string
  name: string
  marker: Marker
  category?: Category
  recordedAt: string
  scheduledDate: string
  occurrenceSchedule?: Schedule
}
export type TrackingState = { trackers: Tracker[]; activity: Activity[] }

export const categoryMarker: Record<Category, Marker> = {
  Bills: 'document', Household: 'basket', Personal: 'person', Maintenance: 'tools', 'Government and renewals': 'document',
  Subscriptions: 'wifi', Chores: 'home',
}

export function dueDate({ schedule }: Pick<Tracker, 'schedule'>) {
  if (schedule.mode === 'cycle') return shiftDate(schedule.lastDone, schedule.interval)
  const { anchor, occurrence, repeat } = schedule
  switch (repeat.kind) {
    case 'weekly': return shiftDate(anchor, 7 * occurrence)
    case 'monthly': return shiftMonths(anchor, occurrence)
    case 'quarterly': return shiftMonths(anchor, 3 * occurrence)
    case 'yearly': return shiftMonths(anchor, 12 * occurrence)
    case 'custom': return shiftDate(anchor, repeat.days * occurrence)
  }
}

export function repeatLabel(repeat: Repeat) {
  if (repeat.kind === 'custom') return `Every ${repeat.days} days`
  return { weekly: 'Weekly', monthly: 'Monthly', quarterly: 'Every 3 months', yearly: 'Yearly' }[repeat.kind]
}

export function sameSchedule(a: Schedule, b: Schedule) {
  if (a.mode === 'cycle') return b.mode === 'cycle' && a.lastDone === b.lastDone && a.interval === b.interval &&
    (a.sameDayCount ?? 0) === (b.sameDayCount ?? 0)
  return b.mode === 'fixed' && a.anchor === b.anchor && a.occurrence === b.occurrence && a.repeat.kind === b.repeat.kind &&
    (a.repeat.kind !== 'custom' || (b.repeat.kind === 'custom' && a.repeat.days === b.repeat.days))
}

function validInterval(days: number) {
  return Number.isInteger(days) && days >= 1 && days <= 3650
}

function validAmount(amount: number | undefined) {
  return amount === undefined || (Number.isFinite(amount) && amount >= 0 && amount <= 999999999 &&
    Math.abs(amount - Math.round(amount * 100) / 100) < 1e-8)
}

export function validateDraft(draft: TrackerDraft, today: string): string | undefined {
  if (!draft.name.trim() || draft.name.trim().length > 80) return 'Enter a tracker name of up to 80 characters.'
  if (!categories.includes(draft.category)) return 'Choose a category.'
  if (!validAmount(draft.amount)) return 'Enter a valid estimated amount.'
  if ((draft.notes?.trim().length ?? 0) > 300) return 'Keep notes to 300 characters.'
  if ((draft.assignee?.trim().length ?? 0) > 40) return 'Keep the assignee name to 40 characters.'
  if (draft.account && Object.entries(accountFieldLimits).some(([field, limit]) =>
    (draft.account?.[field as keyof AccountDetails]?.trim().length ?? 0) > limit)) return 'Keep each account field to 80 characters.'
  const schedule = draft.schedule
  if (schedule.mode === 'fixed') {
    if (!isCalendarDate(schedule.date) || schedule.date < minTrackingDate) return 'Enter a valid due date.'
    if (schedule.repeat.kind === 'custom' && !validInterval(schedule.repeat.days)) return 'Enter a repeat interval from 1 to 3650 days.'
  } else {
    if (!isCalendarDate(schedule.lastDone) || schedule.lastDone < minTrackingDate || schedule.lastDone > today) return 'Enter a valid last done date on or before today.'
    if (!validInterval(schedule.interval)) return 'Enter an expected interval from 1 to 3650 days.'
  }
}

function scheduleFromDraft(schedule: TrackerDraft['schedule']): Schedule {
  return schedule.mode === 'fixed' ? { mode: 'fixed', anchor: schedule.date, occurrence: 0, repeat: schedule.repeat } : schedule
}

function normalizeDraft(draft: TrackerDraft) {
  const biller = draft.account?.biller?.trim() || undefined
  const nickname = draft.account?.nickname?.trim() || undefined
  const reference = draft.account?.reference?.trim() || undefined
  const number = draft.account?.number?.trim()
  const hotline = draft.account?.hotline?.trim()
  return { ...draft, name: draft.name.trim(), notes: draft.notes?.trim() || undefined, assignee: draft.assignee?.trim() || undefined,
    account: biller || nickname || reference || number || hotline
      ? { biller, nickname, reference, ...(number ? { number } : {}), ...(hotline ? { hotline } : {}) } : undefined }
}

export function createTracker(draft: TrackerDraft, id: string, today: string, marker = categoryMarker[draft.category]): Tracker {
  const error = validateDraft(draft, today)
  if (error) throw new RangeError(error)
  return { ...normalizeDraft(draft), id, marker, schedule: scheduleFromDraft(draft.schedule) }
}

export function editTracker(tracker: Tracker, draft: TrackerDraft, today: string): Tracker {
  if (tracker.archived) return tracker
  const error = validateDraft(draft, today)
  if (error) throw new RangeError(error)
  const old = tracker.schedule
  const next = draft.schedule
  const sameSchedule = old.mode === 'fixed' && next.mode === 'fixed'
    ? dueDate(tracker) === next.date && old.repeat.kind === next.repeat.kind &&
      (old.repeat.kind !== 'custom' || (next.repeat.kind === 'custom' && old.repeat.days === next.repeat.days))
    : old.mode === 'cycle' && next.mode === 'cycle' && old.lastDone === next.lastDone && old.interval === next.interval
  return {
    ...tracker, ...normalizeDraft(draft),
    marker: draft.category === tracker.category ? tracker.marker : categoryMarker[draft.category],
    schedule: sameSchedule ? old : scheduleFromDraft(next),
    lastCompletion: sameSchedule ? tracker.lastCompletion : undefined,
    snoozedUntil: sameSchedule ? tracker.snoozedUntil : undefined,
  }
}

export function setArchived(state: TrackingState, id: string, archived: boolean): TrackingState {
  const tracker = state.trackers.find(item => item.id === id)
  if (!tracker || Boolean(tracker.archived) === archived) return state
  return replaceTracker(state, { ...tracker, archived })
}

function replaceTracker(state: TrackingState, tracker: Tracker): TrackingState {
  return { ...state, trackers: state.trackers.map(item => item.id === tracker.id ? tracker : item) }
}

export function updateTracker(state: TrackingState, id: string, draft: TrackerDraft, today: string, expected?: Tracker): TrackingState {
  const tracker = state.trackers.find(item => item.id === id)
  if (!tracker || tracker.archived) return state
  if (expected && (!sameSchedule(tracker.schedule, expected.schedule) || tracker.lastCompletion?.id !== expected.lastCompletion?.id ||
    tracker.name !== expected.name || tracker.category !== expected.category || tracker.amount !== expected.amount || tracker.notes !== expected.notes ||
    tracker.assignee !== expected.assignee || tracker.remind !== expected.remind || tracker.variableAmount !== expected.variableAmount || tracker.autoDebit !== expected.autoDebit ||
    Object.keys(accountFieldLimits).some(field => tracker.account?.[field as keyof AccountDetails] !== expected.account?.[field as keyof AccountDetails]))) {
    throw new RangeError('This tracker changed in another tab. Reopen it before saving.')
  }
  return replaceTracker(state, editTracker(tracker, draft, today))
}

export function setSnooze(state: TrackingState, id: string, until?: string): TrackingState {
  const tracker = state.trackers.find(item => item.id === id)
  if (!tracker || tracker.archived || tracker.snoozedUntil === until) return state
  if (until !== undefined && (!Number.isFinite(Date.parse(until)) || new Date(until).toISOString() !== until)) {
    throw new RangeError('Choose a valid reminder time.')
  }
  return replaceTracker(state, { ...tracker, snoozedUntil: until })
}

export function advanceSchedule(schedule: Schedule, date: string): Schedule {
  return schedule.mode === 'fixed'
    ? { ...schedule, occurrence: schedule.occurrence + 1 }
    : date === schedule.lastDone
      ? { ...schedule, sameDayCount: (schedule.sameDayCount ?? 0) + 1 }
      : { mode: 'cycle', interval: schedule.interval, lastDone: date }
}

export function matchesOccurrence(record: Activity, trackerId: string, schedule: Schedule) {
  return record.trackerId === trackerId && record.scheduledDate === dueDate({ schedule }) &&
    (record.occurrenceSchedule ? sameSchedule(record.occurrenceSchedule, schedule) :
      schedule.mode !== 'cycle' || !schedule.sameDayCount)
}

function pendingSchedule(tracker: Tracker, activity: Activity[]): Schedule {
  const { schedule, lastCompletion } = tracker
  if (schedule.mode === 'cycle' && lastCompletion && sameSchedule(lastCompletion.previousSchedule, schedule) &&
    activity.some(item => item.id === lastCompletion.id && !item.occurrenceSchedule && item.date === schedule.lastDone)) {
    return advanceSchedule(schedule, schedule.lastDone)
  }
  return schedule
}

export function completionBlockReason(tracker: Tracker, date: string, activity: Activity[] = []): string | undefined {
  if (tracker.schedule.mode === 'cycle' && date < tracker.schedule.lastDone) return 'Today is before the last done date.'
  const schedule = pendingSchedule(tracker, activity)
  if (activity.some(item => matchesOccurrence(item, tracker.id, schedule))) return 'This scheduled occurrence is already in History.'
  try {
    dueDate({ schedule: advanceSchedule(schedule, date) })
  } catch (error) {
    if (!(error instanceof RangeError)) throw error
    return 'The next occurrence falls outside the supported calendar.'
  }
}

export function completeTracker(state: TrackingState, selection: Tracker, id: string, instant: Date, amount?: number): TrackingState {
  const tracker = state.trackers.find(item => item.id === selection.id)
  if (!tracker || tracker.archived || !sameSchedule(tracker.schedule, selection.schedule) ||
    tracker.lastCompletion?.id !== selection.lastCompletion?.id || state.activity.some(item => item.id === id)) return state
  const date = manilaToday(instant)
  if (!validAmount(amount)) throw new RangeError('Enter a valid actual amount.')
  if (completionBlockReason(tracker, date, state.activity)) return state
  const schedule = pendingSchedule(tracker, state.activity)
  const record: Activity = {
    id, trackerId: tracker.id, name: tracker.name, marker: tracker.marker, category: tracker.category,
    ...(amount === undefined ? {} : { amount }),
    date, recordedAt: instant.toISOString(), scheduledDate: dueDate(tracker), occurrenceSchedule: schedule, handler: tracker.assignee,
  }
  return {
    ...replaceTracker(state, {
      ...tracker, schedule: advanceSchedule(schedule, date),
      snoozedUntil: undefined,
      lastCompletion: { id, previousSchedule: schedule, previousSnooze: tracker.snoozedUntil },
    }),
    activity: [record, ...state.activity],
  }
}

export function undoCompletion(state: TrackingState, trackerId: string, completionId: string): TrackingState {
  const tracker = state.trackers.find(item => item.id === trackerId)
  if (!tracker || tracker.lastCompletion?.id !== completionId) return state
  return {
    ...replaceTracker(state, { ...tracker, schedule: tracker.lastCompletion.previousSchedule,
      snoozedUntil: tracker.snoozedUntil ?? tracker.lastCompletion.previousSnooze, lastCompletion: undefined }),
    activity: state.activity.filter(item => item.id !== completionId),
  }
}

export function validateCompletion(details: CompletionDetails, today: string, earliest?: string): string | undefined {
  if (!isCalendarDate(details.date) || details.date < minTrackingDate || details.date > today) return 'Enter a completion date on or before today.'
  if (earliest && details.date < earliest) return 'This date can’t be before the previous last done date.'
  if (!validAmount(details.amount)) return 'Enter a valid actual amount.'
  if ((details.notes?.trim().length ?? 0) > 300) return 'Keep notes to 300 characters.'
  if ((details.handler?.length ?? 0) > 40 || (details.receipt?.length ?? 0) > 80 ||
    (details.method && !paymentMethods.includes(details.method))) return 'Check the completion details.'
}

export function reviseCompletion(state: TrackingState, completionId: string, details: CompletionDetails, today: string): TrackingState {
  const record = state.activity.find(item => item.id === completionId)
  if (!record) return state
  const tracker = state.trackers.find(item => item.id === record.trackerId && item.lastCompletion?.id === completionId)
  const previous = tracker?.lastCompletion?.previousSchedule
  const error = validateCompletion(details, today, previous?.mode === 'cycle' ? previous.lastDone : undefined)
  if (error) throw new RangeError(error)
  const updated = tracker && previous?.mode === 'cycle'
    ? replaceTracker(state, { ...tracker, schedule: advanceSchedule(previous, details.date) })
    : state
  return {
    ...updated,
    activity: state.activity.map(item => item.id === completionId ? { ...item, ...details, notes: details.notes?.trim() || undefined } : item),
  }
}

export function dashboardSummary(trackers: Tracker[], today: string) {
  const active = trackers.filter(tracker => !tracker.archived)
    .map(tracker => ({ tracker, date: dueDate(tracker) }))
    .sort((a, b) => a.date.localeCompare(b.date))
  const attention = active.filter(({ date }) => date <= today)
  const upcoming = active.filter(({ date }) => date > today)
  const budgetItems = active.filter(({ date, tracker }) => daysBetween(today, date) < 7 && tracker.amount !== undefined)
  const cents = budgetItems.reduce((total, { tracker }) => total + Math.round((tracker.amount ?? 0) * 100), 0)
  return { attention, upcoming, budget: cents / 100, budgetCount: budgetItems.length }
}

export function statusFor(tracker: Tracker, today: string) {
  if (tracker.archived) return { tone: 'neutral', label: 'Archived' }
  const days = daysBetween(today, dueDate(tracker))
  if (days < 0) return { tone: 'red', label: `${Math.abs(days)}d overdue` }
  if (days === 0) return { tone: 'orange', label: 'Due today' }
  if (days <= 3) return { tone: 'orange', label: `In ${days}d` }
  return { tone: 'green', label: `In ${days}d` }
}

