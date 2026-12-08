import { expect, it } from 'vitest'
import { AU, asJD, calendar, mpsToKmps } from './units'
it('uses IAU units and round-trips a TDB calendar as a uniform time label', () => {
  expect(AU).toBe(149597870.7)
  expect(mpsToKmps(80)).toBe(0.08)
  expect(calendar(asJD('2029-04-13T12:00:00'))).toBe('2029-04-13T12:00:00')
})
