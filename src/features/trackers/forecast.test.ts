import { expect, it } from 'vitest'
import { countThrough, forecastDates } from './forecast'
import { completeTracker, createTracker, dueDate } from './model'
import { paydayForecast } from './convenience'

it('forecasts each weekly bill through payday without advancing the tracker', () => {
  const tracker = createTracker({ name: 'Bill', category: 'Bills', amount: 100, schedule: {
    mode: 'fixed', date: '2026-12-02', repeat: { kind: 'weekly' },
  } }, 'bill', '2026-12-01')
  expect(forecastDates(tracker, '2026-12-07', '2026-12-13')).toEqual(['2026-12-09'])
  expect(countThrough(tracker, '2026-12-17')).toBe(3)
  expect(paydayForecast([tracker], '2026-12-01', '2026-12-17')).toEqual({ amount: 300, items: 3, withoutAmount: 0 })
  expect(dueDate(tracker)).toBe('2026-12-02')
})

it('keeps the calendar anchor for quarterly bills and clamps shorter months', () => {
  const tracker = createTracker({ name: 'Quarterly bill', category: 'Bills', schedule: {
    mode: 'fixed', date: '2026-01-31', repeat: { kind: 'quarterly' },
  } }, 'quarterly', '2026-01-31')
  const state = completeTracker({ trackers: [tracker], activity: [] }, tracker, 'done', new Date('2026-01-31T01:00:00Z'))
  expect(dueDate(state.trackers[0])).toBe('2026-04-30')
  expect(forecastDates(state.trackers[0], '2026-04-01', '2026-08-01')).toEqual(['2026-04-30', '2026-07-31'])
})

it('does not guess future cycle completions or overflow late dates', () => {
  const refill = createTracker({ name: 'Refill', category: 'Household', schedule: {
    mode: 'cycle', lastDone: '2026-11-30', interval: 5,
  } }, 'refill', '2026-12-01')
  const final = createTracker({ name: 'Final bill', category: 'Bills', schedule: {
    mode: 'fixed', date: '9999-12-31', repeat: { kind: 'yearly' },
  } }, 'final', '2026-12-01')
  expect(forecastDates(refill, '2026-12-01', '2026-12-31')).toEqual(['2026-12-05'])
  expect(forecastDates(final, '9999-12-30', '9999-12-31')).toEqual(['9999-12-31'])
})

