import { describe, expect, it } from 'vitest'
import { daysBetween, displayDate, isCalendarDate, manilaToday, shiftDate, shiftMonths } from './calendar'

describe('Asia/Manila calendar', () => {
  it.each([
    ['2025-12-31T15:59:59.999Z', '2025-12-31'],
    ['2025-12-31T16:00:00.000Z', '2026-01-01'],
    ['2024-02-28T16:00:00.000Z', '2024-02-29'],
    ['2026-03-08T08:00:00-07:00', '2026-03-08'],
    ['2026-03-08T09:00:00-07:00', '2026-03-09'],
  ])('maps %s to %s', (instant, expected) => {
    expect(manilaToday(new Date(instant))).toBe(expected)
  })

  it('counts civil days across spring and fall daylight-saving transitions', () => {
    expect(daysBetween('2026-03-08', '2026-03-09')).toBe(1)
    expect(daysBetween('2026-11-01', '2026-11-02')).toBe(1)
    expect(daysBetween('2026-11-02', '2026-11-01')).toBe(-1)
    expect(displayDate('2026-03-08', { month: 'long', day: 'numeric' })).toBe('March 8')
  })

  it('validates real dates and rejects timestamps and overflow', () => {
    for (const date of ['2025-02-29', '1900-02-29', '2025-04-31', '2025-1-01', '2025-01-01T00:00:00Z', '0000-01-01']) {
      expect(isCalendarDate(date)).toBe(false)
    }
    expect(isCalendarDate('2000-02-29')).toBe(true)
    expect(() => shiftDate('2025-02-29', 1)).toThrow(RangeError)
    expect(() => shiftDate('2025-01-01', 0.5)).toThrow(RangeError)
    expect(() => shiftDate('9999-12-31', 1)).toThrow(RangeError)
  })

  it.each([
    ['2025-01-31', 1, '2025-02-28'], ['2025-01-31', 2, '2025-03-31'],
    ['2024-01-31', 1, '2024-02-29'], ['2026-03-31', 1, '2026-04-30'],
    ['2026-05-30', 9, '2027-02-28'], ['2026-05-30', 10, '2027-03-30'],
    ['2026-01-31', -2, '2025-11-30'], ['2024-02-29', 12, '2025-02-28'],
    ['2024-02-29', 48, '2028-02-29'], ['2096-02-29', 48, '2100-02-28'],
  ])('shifts %s by %i months to %s', (anchor, months, expected) => {
    expect(shiftMonths(anchor, months)).toBe(expected)
  })

  it('shifts days over year and leap boundaries', () => {
    expect(shiftDate('2025-12-31', 1)).toBe('2026-01-01')
    expect(shiftDate('2024-02-28', 2)).toBe('2024-03-01')
    expect(shiftDate('2024-03-01', -1)).toBe('2024-02-29')
  })
})

