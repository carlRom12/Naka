import { describe, expect, it, vi } from 'vitest'
import { seedDemo } from '../../demo/data'
import { completionShareText, paydayForecast, shareText, snoozeUntil } from './convenience'
import { completeTracker, createTracker, dashboardSummary, dueDate, setSnooze, undoCompletion, type Activity, type TrackerDraft } from './model'
import { presets } from './presets'

const today = '2026-04-04'
const instant = new Date('2026-04-03T16:30:00.000Z')

describe('Philippine presets', () => {
  it('covers all starter categories without supplying dates or cycle intervals', () => {
    expect(presets).toHaveLength(16)
    expect(new Set(presets.map(item => item.category)).size).toBe(5)
    expect(presets.find(item => item.name === 'Motorcycle maintenance')?.mode).toBe('cycle')
    expect(presets.find(item => item.name === 'Motorcycle registration')?.mode).toBe('fixed')
    expect(presets.every(item => Object.keys(item).length === 3)).toBe(true)
  })
})

describe('snoozed reminders', () => {
  it('uses Manila day boundaries for scheduled reminders and real time for one hour', () => {
    expect(snoozeUntil(new Date('2026-04-03T15:59:00Z'), 'tomorrow')).toBe('2026-04-04T00:00:00.000Z')
    expect(snoozeUntil(instant, 'tomorrow')).toBe('2026-04-05T00:00:00.000Z')
    expect(snoozeUntil(instant, 'three-days')).toBe('2026-04-07T00:00:00.000Z')
    expect(snoozeUntil(instant, 'hour')).toBe('2026-04-03T17:30:00.000Z')
  })

  it.each([0, 2])('does not reschedule fixed or cycle trackers and restores the reminder on undo (%i)', index => {
    const seed = seedDemo(today)
    const target = seed.trackers[index]
    const until = snoozeUntil(instant, 'tomorrow')
    const snoozed = setSnooze(seed, target.id, until)
    expect(snoozed.trackers[index].schedule).toBe(target.schedule)
    expect(dueDate(snoozed.trackers[index])).toBe(dueDate(target))
    expect(dashboardSummary(snoozed.trackers, today).budget).toBe(dashboardSummary(seed.trackers, today).budget)
    const completed = completeTracker(snoozed, target, 'new-completion', instant)
    expect(completed.trackers[index].snoozedUntil).toBeUndefined()
    expect(completed.activity[0].scheduledDate).toBe(dueDate(target))
    const undone = undoCompletion(completed, target.id, 'new-completion')
    expect(undone.trackers[index].snoozedUntil).toBe(until)
    expect(setSnooze(undone, target.id).trackers[index].snoozedUntil).toBeUndefined()
    expect(() => setSnooze(seed, target.id, 'bad-date')).toThrow(/valid reminder/)
  })
})

describe('status sharing', () => {
  it('uses actual amounts and excludes completion notes and private input fields', () => {
    const activity: Activity = {
      id: 'paid', trackerId: 'water', name: 'Water bill', marker: 'water', date: today,
      recordedAt: instant.toISOString(), scheduledDate: today, amount: 3420, notes: 'Private reference 0123',
    }
    expect(completionShareText(activity, today, true)).toBe('✅ NAKA-BAYAD NA: Water bill (₱3,420) • Logged as paid today')
    expect(completionShareText({ ...activity, amount: undefined }, '2026-04-05', false))
      .toBe('✅ NAKA NA: Water bill • Logged as done on Apr 4, 2026')
  })

  it('uses native share, copies when unsupported or rejected, and never copies after cancellation', async () => {
    const share = vi.fn<Navigator['share']>().mockResolvedValue(undefined)
    const writeText = vi.fn<Clipboard['writeText']>().mockResolvedValue(undefined)
    const clipboard = { writeText } as unknown as Clipboard
    const native = { share, canShare: () => true, clipboard }
    expect(await shareText('status', native)).toBe('shared')
    expect(share).toHaveBeenCalledWith({ text: 'status' })
    expect(writeText).not.toHaveBeenCalled()
    share.mockRejectedValueOnce({ name: 'AbortError' })
    expect(await shareText('status', native)).toBe('cancelled')
    expect(writeText).not.toHaveBeenCalled()
    expect(await shareText('status', { ...native, canShare: () => false })).toBe('copied')
    share.mockRejectedValueOnce(new Error('Unavailable'))
    expect(await shareText('status', native)).toBe('copied')
    writeText.mockRejectedValueOnce(new Error('Denied'))
    expect(await shareText('status', { ...native, canShare: () => false })).toBe('manual')
  })
})

describe('account details and payday estimates', () => {
  const draft: TrackerDraft = { name: 'Bill', category: 'Bills',
    schedule: { mode: 'fixed', date: today, repeat: { kind: 'monthly' } } }

  it('keeps leading zeros, trims fields, omits empty private entries, and rejects oversized values', () => {
    const tracker = createTracker({ ...draft, account: { biller: '  Biller  ', reference: ' 00123 ' } }, 'a', today)
    expect(tracker.account).toEqual({ biller: 'Biller', nickname: undefined, reference: '00123' })
    expect(createTracker({ ...draft, account: { reference: '  ' } }, 'b', today).account).toBeUndefined()
    expect(() => createTracker({ ...draft, account: { reference: 'x'.repeat(81) } }, 'c', today)).toThrow(/80 characters/)
  })

  it('includes overdue and payday itself, flags missing estimates, and excludes archived and later trackers', () => {
    const tracked = seedDemo(today).trackers
    tracked[3].archived = true
    tracked[1].amount = undefined
    expect(paydayForecast(tracked, today, '2026-04-06')).toEqual({ amount: 4400, items: 3, withoutAmount: 1 })
    expect(paydayForecast(tracked, today, '2026-04-09')).toEqual({ amount: 4400, items: 3, withoutAmount: 1 })
    expect(paydayForecast(tracked, today, '2026-04-03')).toBeUndefined()
    expect(paydayForecast(tracked, today, '2026-02-30')).toBeUndefined()
  })
})

