import { describe, expect, it } from 'vitest'
import { completeTracker, createTracker, dueDate, undoCompletion, type TrackerDraft, type TrackingState } from '../../features/trackers/model'
import { mergeBackup, parseBackup, serializeBackup } from './backup'

const today = '2026-01-31'
const now = new Date('2026-01-31T02:00:00.000Z')
const bill: TrackerDraft = { name: 'Utilities', category: 'Bills', schedule: { mode: 'fixed', date: today, repeat: { kind: 'monthly' } } }
const refill: TrackerDraft = { name: 'Refill', category: 'Household', schedule: { mode: 'cycle', lastDone: '2026-01-24', interval: 7 } }
const empty: TrackingState = { trackers: [], activity: [] }

function start(draft: TrackerDraft) {
  return { trackers: [createTracker(draft, 'tracker', today)], activity: [] }
}

function upload(current: TrackingState, source: TrackingState) {
  return mergeBackup(current, parseBackup(serializeBackup(source, now)))
}

describe('reconciling completion history with local schedules', () => {
  it.each([bill, refill])('restores A then reconciles B for $name without duplicate completion', draft => {
    const a = start(draft)
    const b = completeTracker(a, a.trackers[0], 'completed', now)
    const local = upload(empty, a).state
    const c = upload(local, b)
    expect(c.result).toEqual({ trackers: 0, updated: 1, completions: 1, skipped: 0, duplicates: 0, conflicts: 0 })
    expect(dueDate(c.state.trackers[0])).toBe(draft.schedule.mode === 'fixed' ? '2026-02-28' : '2026-02-07')
    expect(c.state.activity.map(row => row.scheduledDate)).toEqual([today])
    expect(completeTracker(c.state, local.trackers[0], 'stale-checkoff', now)).toBe(c.state)
    const repeat = upload(c.state, b)
    expect(repeat.state).toEqual(c.state)
    expect(repeat.result).toMatchObject({ updated: 0, completions: 0, skipped: 2, duplicates: 1, conflicts: 0 })
    const undone = undoCompletion(c.state, 'tracker', 'completed')
    expect(undone.trackers[0].schedule).toEqual(local.trackers[0].schedule)
    expect(undone.activity).toHaveLength(0)
  })

  it('preserves local edits, archive and snooze state, and unrelated history when advancing', () => {
    const a = start(bill)
    const b = completeTracker(a, a.trackers[0], 'completed', now)
    const edited = { ...a.trackers[0], name: 'Edited bill', category: 'Personal' as const, amount: 75, notes: 'Local note',
      account: { reference: '00123' }, archived: true, snoozedUntil: '2026-02-01T00:00:00.000Z' }
    const unrelated = createTracker(bill, 'other', today)
    const local = completeTracker({ trackers: [edited, unrelated], activity: [] }, unrelated, 'other-checkoff', now)
    const merged = upload(local, b)
    expect(merged.state.trackers[0]).toMatchObject({ ...edited, schedule: b.trackers[0].schedule })
    expect(merged.state.trackers[1]).toBe(local.trackers[1])
    expect(merged.state.activity).toContain(local.activity[0])
  })

  it('deduplicates different IDs for the same occurrence and keeps the local record', () => {
    const a = start(bill)
    const local = completeTracker(a, a.trackers[0], 'local', now)
    const incoming = completeTracker(a, a.trackers[0], 'remote', now)
    const merged = upload(local, incoming)
    expect(merged.result).toMatchObject({ duplicates: 1, completions: 0 })
    expect(merged.state).toEqual(local)
  })

  it('repairs a schedule left behind by a previous import', () => {
    const a = start(bill)
    const b = completeTracker(a, a.trackers[0], 'completed', now)
    const legacyRow = { ...b.activity[0], occurrenceSchedule: undefined }
    const local = { ...a, activity: [legacyRow] }
    expect(completeTracker(local, a.trackers[0], 'duplicate', now)).toBe(local)
    const merged = upload(local, { ...b, activity: [legacyRow] })
    expect(merged.result).toMatchObject({ updated: 1, duplicates: 1, completions: 0 })
    expect(merged.state.trackers[0].schedule).toEqual(b.trackers[0].schedule)
    expect(merged.state.activity).toEqual([legacyRow])
  })

  it('uses legacy history to advance contiguous fixed and cycle occurrences', () => {
    for (const draft of [bill, refill]) {
      const a = start(draft)
      const first = completeTracker(a, a.trackers[0], 'first', now)
      const second = completeTracker(first, first.trackers[0], 'second', new Date('2026-02-07T02:00:00Z'))
      const legacy = { ...second, activity: second.activity.map(row => ({ ...row, occurrenceSchedule: undefined })) }
      const merged = upload(a, legacy)
      expect(merged.state.trackers[0].schedule).toEqual(second.trackers[0].schedule)
      expect(merged.state.activity).toHaveLength(2)
    }
  })

  it('retains a locally edited cadence and keeps proven history from the original cadence', () => {
    const a = start(bill)
    const b = completeTracker(a, a.trackers[0], 'completed', now)
    const edited = start({ ...bill, schedule: { mode: 'fixed', date: today, repeat: { kind: 'weekly' } } })
    const merged = upload(edited, b)
    expect(merged.state.trackers[0].schedule).toEqual(edited.trackers[0].schedule)
    expect(merged.state.activity).toHaveLength(1)
    expect(merged.result).toMatchObject({ conflicts: 1, updated: 0 })
    expect(completeTracker(merged.state, edited.trackers[0], 'weekly', now).activity).toHaveLength(2)
  })

  it('skips a completion whose preceding occurrence is missing on the local schedule', () => {
    const a = start(bill)
    const first = completeTracker(a, a.trackers[0], 'first', now)
    const second = completeTracker(first, first.trackers[0], 'second', now)
    const merged = upload(a, { ...second, activity: [second.activity[0]] })
    expect(merged.state).toEqual(a)
    expect(merged.result).toMatchObject({ conflicts: 1, completions: 0, skipped: 2 })
  })

  it('distinguishes cycle occurrences when early checkoffs share a scheduled calendar date', () => {
    const a = start({ ...refill, schedule: { mode: 'cycle', lastDone: today, interval: 7 } })
    const first = completeTracker(a, a.trackers[0], 'first', now)
    const second = completeTracker(first, first.trackers[0], 'second', new Date('2026-02-07T02:00:00Z'))
    expect(second.activity[0].scheduledDate).toBe(second.activity[1].scheduledDate)
    const merged = upload(a, second)
    expect(merged.state.trackers[0].schedule).toEqual(second.trackers[0].schedule)
    expect(merged.state.activity).toHaveLength(2)
    expect(upload(merged.state, second).result.duplicates).toBe(2)
  })
})

