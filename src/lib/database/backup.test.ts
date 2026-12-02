import { describe, expect, it } from 'vitest'
import { seedDemo } from '../../demo/data'
import { completeTracker, setArchived } from '../../features/trackers/model'
import { mergeBackup, parseBackup, serializeBackup } from './backup'

const instant = new Date('2026-01-31T16:00:00.000Z')

function fixture() {
  const seed = seedDemo('2026-02-01')
  return setArchived(completeTracker(seed, seed.trackers[0], 'test-completion', instant), seed.trackers[0].id, true)
}

function document() {
  return JSON.parse(serializeBackup(fixture(), instant))
}

describe('versioned JSON backups', () => {
  it('round-trips schedules, archive state, completion records and undo references', () => {
    const original = fixture()
    const text = serializeBackup(original, instant)
    expect(JSON.parse(text)).toMatchObject({ format: 'naka-backup', version: 2, exportedAt: instant.toISOString() })
    expect(parseBackup(text)).toEqual(original)
  })

  it('accepts v1 backups and protects the v2 field structure', () => {
    const legacy = document()
    legacy.version = 1
    expect(parseBackup(JSON.stringify(legacy)).trackers).toHaveLength(7)
    const updated = document()
    const tracker = updated.trackers[0]
    tracker.account = { biller: 'Meralco', reference: '012345', number: '001-0910', hotline: '16211' }
    tracker.snoozedUntil = '2026-02-03T00:00:00.000Z'
    expect(parseBackup(JSON.stringify(updated)).trackers[0]).toMatchObject({ account: tracker.account, snoozedUntil: tracker.snoozedUntil })
    tracker.account.pin = '1234'
    expect(() => parseBackup(JSON.stringify(updated))).toThrow(/account/)
    delete tracker.account.pin
    tracker.snoozedUntil = 'tomorrow'
    expect(() => parseBackup(JSON.stringify(updated))).toThrow(/snoozedUntil/)
  })

  it('normalizes equivalent UTC timestamp spellings for indexed history ordering', () => {
    const backup = document()
    backup.activity[0].recordedAt = '2026-01-31T16:00:00Z'
    backup.trackers[0].snoozedUntil = '2026-02-02T00:00:00.0Z'
    const parsed = parseBackup(JSON.stringify(backup))
    expect(parsed.activity[0].recordedAt).toBe('2026-01-31T16:00:00.000Z')
    expect(parsed.trackers[0].snoozedUntil).toBe('2026-02-02T00:00:00.000Z')
  })

  it.each(['not JSON', 'null', '[]', '{"version":99}'])('rejects %s', source => {
    expect(() => parseBackup(source)).toThrow()
  })

  it('rejects invalid calendar dates, recurrence overflow, extra fields and fractional centavos', () => {
    const invalid = document()
    invalid.trackers[0].schedule.anchor = '2026-02-29'
    expect(() => parseBackup(JSON.stringify(invalid))).toThrow(/schedule/)
    const overflow = document()
    overflow.trackers[0].schedule.occurrence = 500000
    expect(() => parseBackup(JSON.stringify(overflow))).toThrow(/schedule/)
    const extra = document()
    extra.trackers[0].password = 'test-only'
    expect(() => parseBackup(JSON.stringify(extra))).toThrow(/trackers/)
    const fractional = document()
    fractional.activity[0].amount = 1.233
    expect(() => parseBackup(JSON.stringify(fractional))).toThrow(/amount/)
  })

  it('rejects duplicate records, dangling tracker IDs and invalid undo metadata', () => {
    const duplicate = document()
    duplicate.activity.push(duplicate.activity[0])
    expect(() => parseBackup(JSON.stringify(duplicate))).toThrow(/duplicate/)
    const orphan = document()
    orphan.activity[0].trackerId = 'missing'
    expect(() => parseBackup(JSON.stringify(orphan))).toThrow(/missing tracker/)
    const invalid = document()
    invalid.activity[0].scheduledDate = '2026-02-01'
    expect(() => parseBackup(JSON.stringify(invalid))).toThrow(/scheduled occurrence/)
    delete invalid.activity[0].occurrenceSchedule
    expect(() => parseBackup(JSON.stringify(invalid))).toThrow(/undo/)
    const inconsistent = document()
    inconsistent.trackers[0].schedule.occurrence++
    expect(() => parseBackup(JSON.stringify(inconsistent))).toThrow(/inconsistent undo schedule/)
  })

  it('preserves existing records and strips an undo pointer whose imported activity ID conflicts', () => {
    const imported = fixture()
    const local = seedDemo('2026-02-01')
    local.trackers = local.trackers.filter(item => item.id !== imported.trackers[0].id)
    local.trackers[0] = { ...local.trackers[0], name: 'Local name' }
    local.activity.push({ ...local.activity[0], id: 'test-completion' })
    const result = mergeBackup(local, imported)
    expect(result.result).toEqual({ trackers: 1, updated: 0, completions: 0, skipped: 9, duplicates: 2, conflicts: 1 })
    expect(result.state.trackers[0].name).toBe('Local name')
    expect(result.state.trackers.at(-1)?.lastCompletion).toBeUndefined()
  })
})

