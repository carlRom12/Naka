import { expect, it } from 'vitest'
import { completeTracker, createTracker } from '../features/trackers/model'
import { removeSampleData, seedDemo } from './data'

it('removes built-in samples and their linked history while preserving independently created records', () => {
  const today = '2026-12-01'
  const seed = seedDemo(today)
  const original = createTracker({ name: 'Meralco', category: 'Bills',
    schedule: { mode: 'fixed', date: today, repeat: { kind: 'monthly' } },
  }, 'my-own-tracker', today)
  const instant = new Date('2026-12-01T03:00:00Z')
  const withPersonal = completeTracker({ ...seed, trackers: [...seed.trackers, original] }, original, 'my-own-completion', instant)
  const withSamples = completeTracker(withPersonal, seed.trackers[0], 'sample-checkoff', instant)
  const reset = removeSampleData(withSamples)
  expect(reset.result).toEqual({ trackers: 7, completions: 3 })
  expect(reset.state.trackers.map(item => item.id)).toEqual(['my-own-tracker'])
  expect(reset.state.activity.map(item => item.id)).toEqual(['my-own-completion'])
  expect(removeSampleData(reset.state)).toEqual({ state: reset.state, result: { trackers: 0, completions: 0 } })
})

