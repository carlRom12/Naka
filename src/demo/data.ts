import { shiftDate } from '../lib/date/calendar'
import { createTracker, dueDate, type Activity, type Schedule, type TrackerDraft, type TrackingState } from '../features/trackers/model'

const sampleIds = {
  meralco: 'meralco', water: 'water', lpg: 'lpg', internet: 'internet',
  rice: 'rice', groceries: 'groceries', rent: 'rent',
}
const sampleTrackerIds = new Set(Object.values(sampleIds))

export function isSampleTracker(id: string) {
  return sampleTrackerIds.has(id)
}

export function removeSampleData(current: TrackingState) {
  const trackers = current.trackers.filter(item => !isSampleTracker(item.id))
  const activity = current.activity.filter(item => !isSampleTracker(item.trackerId))
  return {
    state: { trackers, activity },
    result: { trackers: current.trackers.length - trackers.length, completions: current.activity.length - activity.length },
  }
}

export function seedDemo(today: string): TrackingState {
  const date = (offset: number) => shiftDate(today, offset)
  const fixed = (offset: number): TrackerDraft['schedule'] => ({ mode: 'fixed', date: date(offset), repeat: { kind: 'monthly' } })
  const trackers = [
    createTracker({ name: 'Meralco', category: 'Bills', amount: 3420, schedule: fixed(-2) }, sampleIds.meralco, today, 'power'),
    createTracker({ name: 'Water bill', category: 'Bills', amount: 780, schedule: fixed(0) }, sampleIds.water, today, 'water'),
    createTracker({ name: 'LPG refill', category: 'Household', amount: 980,
      schedule: { mode: 'cycle', lastDone: date(-43), interval: 45 } }, sampleIds.lpg, today, 'gas'),
    createTracker({ name: 'Home internet', category: 'Bills', amount: 1699, schedule: fixed(5) }, sampleIds.internet, today, 'wifi'),
    createTracker({ name: 'Rice refill', category: 'Household', amount: 640,
      schedule: { mode: 'cycle', lastDone: date(-20), interval: 30 } }, sampleIds.rice, today, 'basket'),
    createTracker({ name: 'Groceries', category: 'Household', amount: 1250,
      schedule: { mode: 'cycle', lastDone: date(-1), interval: 14 } }, sampleIds.groceries, today, 'basket'),
    createTracker({ name: 'Rent', category: 'Bills', amount: 8500, schedule: fixed(14) }, sampleIds.rent, today, 'home'),
  ]
  const groceries: Schedule = { mode: 'cycle', lastDone: date(-15), interval: 14 }
  const rent: Schedule = { mode: 'fixed', anchor: date(14), occurrence: -1, repeat: { kind: 'monthly' } }
  const activity: Activity[] = [
    { id: 'demo-groceries', trackerId: sampleIds.groceries, name: 'Groceries', marker: 'basket', amount: 1250,
      date: date(-1), recordedAt: `${date(-1)}T04:00:00.000Z`, scheduledDate: dueDate({ schedule: groceries }), notes: 'Weekly market run.' },
    { id: 'demo-rent', trackerId: sampleIds.rent, name: 'Rent', marker: 'home', amount: 8500,
      date: date(-3), recordedAt: `${date(-3)}T04:00:00.000Z`, scheduledDate: dueDate({ schedule: rent }) },
  ]
  return { trackers, activity }
}

