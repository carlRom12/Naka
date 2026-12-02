import { describe, expect, it } from 'vitest'
import { completeTracker, createTracker, dashboardSummary, dueDate, editTracker, reviseCompletion, setArchived, statusFor, undoCompletion, updateTracker, validateCompletion, validateDraft, type Tracker, type TrackerDraft, type TrackingState } from './model'

const today = '2026-04-04'
const instant = new Date('2026-04-03T16:15:00Z')
const fixedDraft: TrackerDraft = { name: 'Electricity', category: 'Bills', amount: 80.25,
  schedule: { mode: 'fixed', date: '2026-01-31', repeat: { kind: 'monthly' } } }
const cycleDraft: TrackerDraft = { name: 'Rice', category: 'Household',
  schedule: { mode: 'cycle', lastDone: '2026-03-20', interval: 14 } }
const fixed = createTracker(fixedDraft, 'fixed', today)
const cycle = createTracker(cycleDraft, 'cycle', today)
const setup = (...trackers: Tracker[]): TrackingState => ({ trackers, activity: [] })

describe('fixed recurrences', () => {
  it('leaves both the tracker and history intact when another occurrence exceeds the supported calendar', () => {
    const tracker = createTracker({ ...fixedDraft, schedule: { mode: 'fixed', date: '9999-12-31', repeat: { kind: 'weekly' } } }, 'limit', today)
    const state = setup(tracker)
    expect(completeTracker(state, tracker, 'one', instant)).toBe(state)
    expect(dueDate(tracker)).toBe('9999-12-31')
  })

  it('advances one occurrence per checkoff while preserving the original month-end anchor and scheduled dates', () => {
    const first = completeTracker(setup(fixed), fixed, 'one', instant)
    expect(dueDate(first.trackers[0])).toBe('2026-02-28')
    const second = completeTracker(first, first.trackers[0], 'two', instant)
    expect(dueDate(second.trackers[0])).toBe('2026-03-31')
    expect(statusFor(second.trackers[0], today).label).toBe('4d overdue')
    expect(second.trackers[0].schedule).toMatchObject({ anchor: '2026-01-31', occurrence: 2 })
    expect(second.activity.map(item => item.scheduledDate)).toEqual(['2026-02-28', '2026-01-31'])
    expect(second.activity[0]).toMatchObject({ date: today, recordedAt: instant.toISOString() })
    expect(second.activity[0].amount).toBeUndefined()
  })

  it('advances early payments from the scheduled date', () => {
    const tracker = createTracker({ ...fixedDraft, schedule: { mode: 'fixed', date: '2026-04-30', repeat: { kind: 'monthly' } } }, 'early', today)
    expect(dueDate(completeTracker(setup(tracker), tracker, 'one', instant).trackers[0])).toBe('2026-05-30')
  })

  it.each([
    [{ kind: 'weekly' } as const, '2026-04-04', '2026-04-11'],
    [{ kind: 'custom', days: 17 } as const, '2026-04-04', '2026-04-21'],
    [{ kind: 'yearly' } as const, '2024-02-29', '2025-02-28'],
  ])('supports %j', (repeat, date, next) => {
    const tracker = createTracker({ ...fixedDraft, schedule: { mode: 'fixed', date, repeat } }, 'item', today)
    expect(dueDate(completeTracker(setup(tracker), tracker, 'one', instant).trackers[0])).toBe(next)
  })
})

describe('cycles and completion details', () => {
  it('derives the expected date, advances from Manila completion day, and keeps the interval', () => {
    expect(dueDate(cycle)).toBe('2026-04-03')
    const next = completeTracker(setup(cycle), cycle, 'one', instant)
    expect(next.trackers[0].schedule).toEqual({ mode: 'cycle', lastDone: today, interval: 14 })
    expect(dueDate(next.trackers[0])).toBe('2026-04-18')
    expect(completeTracker(next, cycle, 'stale', instant)).toBe(next)
    expect(completeTracker(next, next.trackers[0], 'one', instant)).toBe(next)
  })

  it('recalculates from a corrected date and keeps the recorded timestamp, original schedule and actual amount', () => {
    const completed = completeTracker(setup(cycle), cycle, 'one', instant)
    const corrected = reviseCompletion(completed, 'one', { date: '2026-04-01', amount: 0, notes: '  Refilled  ' }, today)
    expect(dueDate(corrected.trackers[0])).toBe('2026-04-15')
    expect(corrected.activity[0]).toMatchObject({ date: '2026-04-01', amount: 0, notes: 'Refilled',
      recordedAt: instant.toISOString(), scheduledDate: '2026-04-03' })
    expect(() => reviseCompletion(completed, 'one', { date: '2026-03-19' }, today)).toThrow('previous last done date')
    expect(() => reviseCompletion(completed, 'one', { date: '2026-04-05' }, today)).toThrow('on or before today')
  })

  it('does not move a fixed schedule when the completion date is corrected', () => {
    const completed = completeTracker(setup(fixed), fixed, 'one', instant)
    const revised = reviseCompletion(completed, 'one', { date: '2026-04-01', amount: 12.34 }, today)
    expect(revised.trackers).toBe(completed.trackers)
    expect(revised.activity[0].date).toBe('2026-04-01')
  })
})

describe('undo, editing and archiving', () => {
  it.each([fixed, cycle])('undoes $id and is idempotent', tracker => {
    const completed = completeTracker(setup(tracker), tracker, 'one', instant)
    const undone = undoCompletion(completed, tracker.id, 'one')
    expect(undone.trackers[0].schedule).toEqual(tracker.schedule)
    expect(undone.activity).toEqual([])
    expect(undoCompletion(undone, tracker.id, 'one')).toBe(undone)
  })

  it('targets only the latest completion for a tracker and keeps other history', () => {
    const first = completeTracker(setup(fixed), fixed, 'one', instant)
    const second = completeTracker(first, first.trackers[0], 'two', instant)
    expect(undoCompletion(second, fixed.id, 'one')).toBe(second)
    const undone = undoCompletion(second, fixed.id, 'two')
    expect(undone.activity).toEqual(first.activity)
    expect(dueDate(undone.trackers[0])).toBe('2026-02-28')
  })

  it('preserves the anchor, marker, and history for metadata edits during a clamped month', () => {
    const completed = completeTracker(setup(fixed), fixed, 'one', instant)
    const edited = updateTracker(completed, fixed.id, { ...fixedDraft, name: 'Renamed',
      schedule: { mode: 'fixed', date: '2026-02-28', repeat: { kind: 'monthly' } } }, today)
    expect(edited.activity).toBe(completed.activity)
    expect(edited.trackers[0].schedule).toBe(completed.trackers[0].schedule)
    expect(undoCompletion(edited, fixed.id, 'one').trackers[0].name).toBe('Renamed')
    expect(dueDate(completeTracker(edited, edited.trackers[0], 'two', instant).trackers[0])).toBe('2026-03-31')
    expect(edited.activity[0].name).toBe('Electricity')
  })

  it('honors explicit schedule changes and does not undo across them', () => {
    const completed = completeTracker(setup(fixed), fixed, 'one', instant)
    const edited = updateTracker(completed, fixed.id, { ...cycleDraft, category: 'Maintenance' }, today)
    expect(edited.trackers[0].marker).toBe('tools')
    expect(edited.trackers[0].schedule).toEqual(cycleDraft.schedule)
    expect(undoCompletion(edited, fixed.id, 'one')).toBe(edited)
    expect(edited.activity).toBe(completed.activity)
    expect(reviseCompletion(edited, 'one', { date: '2026-04-01' }, today).trackers).toBe(edited.trackers)
  })

  it('archives without erasing history or changing the schedule and can restore', () => {
    const completed = completeTracker(setup(fixed), fixed, 'one', instant)
    const archived = setArchived(completed, fixed.id, true)
    expect(archived.activity).toBe(completed.activity)
    expect(archived.trackers[0].schedule).toBe(completed.trackers[0].schedule)
    expect(dashboardSummary(archived.trackers, today).attention).toEqual([])
    expect(completeTracker(archived, archived.trackers[0], 'two', instant)).toBe(archived)
    expect(editTracker(archived.trackers[0], cycleDraft, today)).toBe(archived.trackers[0])
    expect(dashboardSummary(setArchived(archived, fixed.id, false).trackers, today).attention).toHaveLength(1)
  })
})

describe('validation and urgency', () => {
  it('rejects invalid names, dates, intervals and actual amounts', () => {
    expect(validateDraft({ ...fixedDraft, name: '  ' }, today)).toMatch(/name/)
    expect(validateDraft({ ...fixedDraft, schedule: { mode: 'fixed', date: '2025-02-29', repeat: { kind: 'monthly' } } }, today)).toMatch(/due date/)
    expect(validateDraft({ ...cycleDraft, schedule: { mode: 'cycle', lastDone: '2026-04-05', interval: 7 } }, today)).toMatch(/last done/)
    expect(validateDraft({ ...cycleDraft, schedule: { mode: 'cycle', lastDone: today, interval: 1.5 } }, today)).toMatch(/interval/)
    expect(validateCompletion({ date: today, amount: Number.NaN }, today)).toMatch(/amount/)
    expect(validateCompletion({ date: today, amount: 1.001 }, today)).toMatch(/amount/)
  })

  it('sorts by urgency and excludes expenses outside the seven-day window', () => {
    const item = (date: string, amount?: number) => createTracker({ ...fixedDraft, amount, schedule: { mode: 'fixed', date, repeat: { kind: 'weekly' } } }, date, today)
    const overdue = item('2026-04-01', 0.1)
    const due = item(today, 0.2)
    const near = item('2026-04-07')
    const edge = item('2026-04-10')
    const later = item('2026-04-11', 99)
    const result = dashboardSummary([later, due, edge, near, overdue], today)
    expect(result.attention.map(item => item.tracker)).toEqual([overdue, due])
    expect(result.upcoming.map(item => item.tracker)).toEqual([near, edge, later])
    expect(result.budget).toBe(0.3)
    expect(statusFor(due, today)).toEqual({ tone: 'orange', label: 'Due today' })
    expect(statusFor(near, today)).toEqual({ tone: 'orange', label: 'In 3d' })
    expect(statusFor(edge, today)).toEqual({ tone: 'green', label: 'In 6d' })
  })
})

