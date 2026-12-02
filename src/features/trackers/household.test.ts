import { expect, it } from 'vitest'
import { defaultHousehold, digestDue, resolvePayday, trackerReminderReady } from './household'
import { createTracker, dueDate } from './model'

it('uses the 15th and 30th in Manila, clamping February', () => {
  const household = { ...defaultHousehold, paydayCycle: '15-30' } as const
  expect(resolvePayday('2028-02-16', household)).toBe('2028-02-29')
  expect(resolvePayday('2026-02-16', household)).toBe('2026-02-28')
  expect(resolvePayday('2026-12-31', household)).toBe('2027-01-15')
  expect(digestDue(Date.parse('2026-12-02T00:00:00Z'), '08:00')).toBe(true)
  expect(digestDue(Date.parse('2026-12-01T23:59:00Z'), '08:00')).toBe(false)
})

it('honors the due-date lead time and snooze without changing the schedule', () => {
  const today = '2026-12-02'
  const now = Date.parse('2026-12-02T00:00:00Z')
  const tracker = createTracker({ name: 'Bill', category: 'Bills', remind: true,
    schedule: { mode: 'fixed', date: '2026-12-03', repeat: { kind: 'monthly' } }
  }, 'bill', today)
  expect(trackerReminderReady(tracker, today, now, 0)).toBe(false)
  expect(trackerReminderReady(tracker, today, now, 1)).toBe(true)
  expect(trackerReminderReady({ ...tracker, snoozedUntil: '2026-12-02T01:00:00Z' }, today, now, 1)).toBe(false)
  expect(dueDate(tracker)).toBe('2026-12-03')
})

