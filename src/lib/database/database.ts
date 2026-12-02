import Dexie, { type Table } from 'dexie'
import type { Activity, Tracker, TrackingState } from '../../features/trackers/model'
import { isCalendarDate } from '../date/calendar'
import { normalizeHousehold, type Household } from '../../features/trackers/household'

type Preference = { key: 'payday' | 'digest-delivered'; value: string } | { key: 'household'; value: Household }
export type HouseholdSnapshot = TrackingState & { payday?: string; household?: Household }

export class NakaDatabase extends Dexie {
  readonly trackers!: Table<Tracker, string>
  readonly activity!: Table<Activity, string>
  readonly preferences!: Table<Preference, Preference['key']>

  constructor(name = 'naka') {
    super(name)
    this.version(1).stores({ trackers: 'id', activity: 'id, trackerId' })
    this.version(2).stores({ trackers: 'id', activity: 'id, trackerId, recordedAt, [trackerId+date]' })
      .upgrade(transaction => transaction.table<Tracker>('trackers').toCollection().modify(tracker => {
        tracker.archived ??= false
      }))
    this.version(3).stores({ preferences: 'key' })
  }

  private async snapshot(): Promise<TrackingState> {
    const [trackers, activity] = await Promise.all([
      this.trackers.toArray(),
      this.activity.orderBy('recordedAt').reverse().toArray(),
    ])
    return { trackers, activity }
  }

  read(): Promise<HouseholdSnapshot> {
    return this.transaction('r', this.trackers, this.activity, this.preferences, async () => {
      const [state, payday, household] = await Promise.all([this.snapshot(), this.preferences.get('payday'), this.preferences.get('household')])
      return { ...state, ...(payday?.key === 'payday' && { payday: payday.value }),
        ...(household?.key === 'household' && { household: household.value }) }
    })
  }

  async saveHousehold(household: Household) {
    await this.preferences.put({ key: 'household', value: normalizeHousehold(household) })
  }

  async claimDigest(today: string) {
    return this.transaction('rw', this.preferences, async () => {
      const settings = await this.preferences.get('household')
      if (settings?.key !== 'household' || !settings.value.deviceNotifications) return false
      const previous = await this.preferences.get('digest-delivered')
      if (previous?.value === today) return false
      await this.preferences.put({ key: 'digest-delivered', value: today })
      return true
    })
  }

  async clearHousehold() {
    await this.transaction('rw', this.trackers, this.activity, this.preferences, async () => {
      await this.activity.clear()
      await this.trackers.clear()
      await this.preferences.clear()
    })
  }

  async savePayday(date?: string) {
    if (date === undefined) await this.preferences.delete('payday')
    else {
      if (!isCalendarDate(date)) throw new RangeError('Choose a valid payday.')
      await this.preferences.put({ key: 'payday', value: date })
    }
  }

  change<Result>(apply: (state: TrackingState) => { state: TrackingState; result: Result }) {
    return this.transaction('rw', this.trackers, this.activity, async () => {
      const before = await this.snapshot()
      const { state, result } = apply(before)
      await writeChanges(this.trackers, before.trackers, state.trackers)
      await writeChanges(this.activity, before.activity, state.activity)
      return result
    })
  }

  update(apply: (state: TrackingState) => TrackingState) {
    return this.change(before => {
      const state = apply(before)
      return { state, result: state !== before }
    })
  }
}

async function writeChanges<Record extends { id: string }>(table: Table<Record, string>, before: Record[], after: Record[]) {
  if (before === after) return
  const previous = new Map(before.map(record => [record.id, record]))
  const retained = new Set(after.map(record => record.id))
  const removed = before.filter(record => !retained.has(record.id)).map(record => record.id)
  const changed = after.filter(record => previous.get(record.id) !== record)
  if (removed.length) await table.bulkDelete(removed)
  if (changed.length) await table.bulkPut(changed)
}

export const database = new NakaDatabase()

