import { expect, it } from 'vitest'
import { AU, asJD, calendar, mpsToKmps } from './units'
it('uses IAU units and round-trips a TDB calendar as a uniform time label', () => {
  expect(AU).toBe(149597870.7)
  expect(mpsToKmps(80)).toBe(0.08)
  expect(calendar(asJD('2029-04-13T12:00:00'))).toBe('2029-04-13T12:00:00')
})
it('preserves entered minute and second boundaries at Julian-date precision', () => {
  for (const time of ['2028-06-25T01:01:00', '2028-06-25T23:59:59', '2029-04-13T00:00:01']) {
    expect(calendar(asJD(time))).toBe(time)
  }
})
