// @vitest-environment node
import 'fake-indexeddb/auto'
import Dexie from 'dexie'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { completeTracker, dueDate, undoCompletion, updateTracker, type TrackingState } from '../../features/trackers/model'
import { seedDemo } from '../../demo/data'
import { mergeBackup, parseBackup, serializeBackup } from './backup'
import { NakaDatabase } from './database'

const name = 'naka-storage-test'
const today = '2026-02-01'
const instant = new Date('2026-01-31T16:00:00.000Z')
let db: NakaDatabase

beforeEach(() => { db = new NakaDatabase(name) })
afterEach(async () => { await db.delete() })

describe('versioned tracking storage', () => {
  it('starts empty, persists data across connections, and keeps undo after reopening', async () => {
    expect(await db.read()).toEqual({ trackers: [], activity: [] })
    const seed = seedDemo(today)
    await db.update(() => seed)
    const selection = seed.trackers[0]
    await db.update(current => completeTracker(current, selection, 'completion-one', instant))
    db.close()
    db = new NakaDatabase(name)
    const reopened = await db.read()
    expect(reopened.activity[0]).toMatchObject({ id: 'completion-one', trackerId: selection.id, date: today })
    expect(dueDate(reopened.trackers.find(item => item.id === selection.id)!)).not.toBe(dueDate(selection))
    await db.update(current => undoCompletion(current, selection.id, 'completion-one'))
    const undone = await db.read()
    expect(undone.activity.map(item => item.id)).not.toContain('completion-one')
    expect(dueDate(undone.trackers.find(item => item.id === selection.id)!)).toBe(dueDate(selection))
  })

  it('upgrades version 1 rows and retains history indexes through version 3', async () => {
    const old = new Dexie(name)
    old.version(1).stores({ trackers: 'id', activity: 'id, trackerId' })
    const seed = seedDemo(today)
    await old.table('trackers').bulkAdd([{ ...seed.trackers[0], archived: true }, seed.trackers[5]])
    await old.table('activity').add(seed.activity[0])
    old.close()
    const migrated = await db.read()
    expect(db.verno).toBe(3)
    expect(migrated.trackers.find(item => item.id === seed.trackers[0].id)?.archived).toBe(true)
    expect(migrated.trackers.find(item => item.id === seed.trackers[5].id)?.archived).toBe(false)
    expect(migrated.activity).toEqual([seed.activity[0]])
    expect(await db.activity.where('[trackerId+date]').equals([seed.activity[0].trackerId, seed.activity[0].date]).first()).toEqual(seed.activity[0])
  })

  it('migrates version 2 data and persists and clears the optional payday without touching trackers', async () => {
    const old = new Dexie(name)
    old.version(2).stores({ trackers: 'id', activity: 'id, trackerId, recordedAt, [trackerId+date]' })
    const seed = seedDemo(today)
    await old.table('trackers').bulkAdd(seed.trackers)
    await old.table('activity').bulkAdd(seed.activity)
    old.close()
    expect((await db.read()).payday).toBeUndefined()
    await db.savePayday('2026-02-15')
    db.close()
    db = new NakaDatabase(name)
    expect((await db.read()).payday).toBe('2026-02-15')
    await db.savePayday()
    expect(await db.read()).toEqual({ trackers: expect.arrayContaining(seed.trackers), activity: seed.activity })
  })

  it('serializes cross-connection completions of the same occurrence', async () => {
    const seed = seedDemo(today)
    await db.update(() => seed)
    const tab = new NakaDatabase(name)
    try {
      const target = (await tab.read()).trackers.find(item => item.id === seed.trackers[0].id)!
      const results = await Promise.all([
        db.update(state => completeTracker(state, seed.trackers[0], 'one', instant)),
        tab.update(state => completeTracker(state, target, 'two', instant)),
      ])
      expect(results.filter(Boolean)).toHaveLength(1)
      const current = await db.read()
      expect(current.activity.filter(row => row.trackerId === target.id)).toHaveLength(1)
      expect(current.trackers.find(row => row.id === target.id)?.schedule).toMatchObject({ occurrence: 1 })
    } finally {
      tab.close()
    }
  })

  it('rolls tracker changes back if writing completion history fails', async () => {
    const seed = seedDemo(today)
    await db.update(() => seed)
    const original = await db.read()
    await expect(db.update(state => ({
      trackers: [{ ...state.trackers[0], name: 'Unsaved' }, ...state.trackers.slice(1)],
      activity: [...state.activity, { ...state.activity[0], id: undefined }],
    } as TrackingState))).rejects.toThrow()
    expect(await db.read()).toEqual(original)
  })

  it('rejects a stale edit rather than resetting a newly completed schedule', async () => {
    const seed = seedDemo(today)
    await db.update(() => seed)
    const original = seed.trackers[0]
    await db.update(state => completeTracker(state, original, 'one', instant))
    await expect(db.update(state => updateTracker(state, original.id, {
      name: 'Renamed', category: original.category,
      schedule: { mode: 'fixed', date: dueDate(original), repeat: { kind: 'monthly' } },
    }, today, original))).rejects.toThrow('changed in another tab')
    const fresh = await db.read()
    expect(fresh.activity[0].id).toBe('one')
    expect(fresh.trackers.find(row => row.id === original.id)?.schedule).toMatchObject({ occurrence: 1 })
  })

  it('merges duplicate backups atomically without deleting newer local state', async () => {
    const seed = seedDemo(today)
    const apply = (current: TrackingState) => mergeBackup(current, seed)
    expect(await db.change(apply)).toEqual({ trackers: 7, updated: 0, completions: 2, skipped: 0, duplicates: 0, conflicts: 0 })
    await db.update(state => ({ ...state, trackers: state.trackers.map(item => ({ ...item, archived: true })) }))
    expect(await db.change(apply)).toEqual({ trackers: 0, updated: 0, completions: 0, skipped: 9, duplicates: 2, conflicts: 0 })
    expect((await db.read()).trackers.every(item => item.archived)).toBe(true)
  })

  it('rolls back a reconciled schedule when the matching completion write fails', async () => {
    const a = seedDemo(today)
    const tracker = a.trackers[0]
    const b = completeTracker(a, tracker, 'imported-completion', instant)
    await db.change(current => mergeBackup(current, parseBackup(serializeBackup(a))))
    const before = await db.read()
    const source = parseBackup(serializeBackup(b))
    const failedWrite = vi.spyOn(db.activity, 'bulkPut').mockRejectedValueOnce(new Error('Test write failure'))
    try {
      await expect(db.change(current => mergeBackup(current, source))).rejects.toThrow('Test write failure')
    } finally {
      failedWrite.mockRestore()
    }
    expect(await db.read()).toEqual(before)
    expect(await db.change(current => mergeBackup(current, source))).toMatchObject({ updated: 1, completions: 1 })
    expect((await db.read()).activity.some(record => record.id === 'imported-completion')).toBe(true)
  })
})

