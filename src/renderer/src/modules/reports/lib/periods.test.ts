import { describe, expect, it } from 'vitest'
import { customRange, presetRange } from './periods'

// Built from local dates so the test passes in any time zone.
const local = (y: number, m: number, d: number): string => new Date(y, m - 1, d).toISOString()
const now = new Date(2026, 9, 25, 15, 30) // 25 Oct 2026, 3:30 p. m.

describe('presetRange', () => {
  it('covers whole local days', () => {
    expect(presetRange('today', now)).toEqual({
      from: local(2026, 10, 25),
      to: local(2026, 10, 26)
    })
    expect(presetRange('yesterday', now)).toEqual({
      from: local(2026, 10, 24),
      to: local(2026, 10, 25)
    })
    expect(presetRange('last7', now)).toEqual({
      from: local(2026, 10, 19),
      to: local(2026, 10, 26)
    })
  })

  it('handles months, including January going back to December', () => {
    expect(presetRange('thisMonth', now)).toEqual({
      from: local(2026, 10, 1),
      to: local(2026, 10, 26)
    })
    expect(presetRange('lastMonth', now)).toEqual({
      from: local(2026, 9, 1),
      to: local(2026, 10, 1)
    })
    expect(presetRange('lastMonth', new Date(2027, 0, 10))).toEqual({
      from: local(2026, 12, 1),
      to: local(2027, 1, 1)
    })
  })
})

describe('customRange', () => {
  it('includes both days', () => {
    expect(customRange('2026-10-01', '2026-10-03')).toEqual({
      from: local(2026, 10, 1),
      to: local(2026, 10, 4)
    })
  })

  it('accepts a single day and rejects reversed or missing dates', () => {
    expect(customRange('2026-10-05', '2026-10-05')).toEqual({
      from: local(2026, 10, 5),
      to: local(2026, 10, 6)
    })
    expect(customRange('2026-10-05', '2026-10-01')).toBeNull()
    expect(customRange('', '2026-10-01')).toBeNull()
  })
})

describe('working day that ends after midnight (a bar)', () => {
  const at = (d: number, h: number, min = 0): Date => new Date(2026, 9, d, h, min)
  const instant = (d: number, h: number): string => new Date(2026, 9, d, h).toISOString()

  it('at 12:30 a.m. "today" is still the day before, until 6 a.m.', () => {
    expect(presetRange('today', at(29, 0, 30), 6)).toEqual({
      from: instant(28, 6),
      to: instant(29, 6)
    })
    expect(presetRange('yesterday', at(29, 0, 30), 6)).toEqual({
      from: instant(27, 6),
      to: instant(28, 6)
    })
  })

  it('from 6 a.m. on, a new working day starts', () => {
    expect(presetRange('today', at(29, 6), 6)).toEqual({ from: instant(29, 6), to: instant(30, 6) })
  })

  it('custom days and months also start at that hour', () => {
    expect(customRange('2026-10-28', '2026-10-28', 6)).toEqual({
      from: instant(28, 6),
      to: instant(29, 6)
    })
    expect(presetRange('thisMonth', at(29, 22), 6)).toEqual({
      from: instant(1, 6),
      to: instant(30, 6)
    })
  })
})
