import { readFileSync } from 'node:fs'
import { describe, it, expect } from 'vitest'
import type { RunInput, Snapshot, State, Vec } from '../types'
import {
  acceleration,
  propagate,
  segmentMinimum,
  sources,
  validate,
  verlet,
  type Source,
} from './physics'
import { hermite, sample } from './ephemeris'
import { length, sub, toThree } from './vector'
import { DAY } from './units'
import { copyBody, scenario } from './scenarios'
import { initialBodyPosition, pathState, playbackBodyPosition } from './playback'
import { probability } from '../services/format'
import { encounterBody, involvesBody } from '../services/encounters'
const s: Snapshot = JSON.parse(
  readFileSync(new URL('../../public/data/snapshot.json', import.meta.url), 'utf8'),
)
const fixed = (id: string, p: Vec, radius = 1, gm = 0): Source => ({
  id,
  gm,
  radius,
  at: () => ({ p, v: [0, 0, 0] }),
})
const small: RunInput = {
  name: 'test',
  p: [-10, 0, 0],
  v: [1, 0, 0],
  mass: 1,
  radius: 0,
  days: 20 / DAY,
  startJd: 0,
  target: 'earth',
  impulse: [0, 1000, 0],
  impulseAt: 4,
  composition: 'Unknown',
}
describe('sandbox body display', () => {
  it('previews the entered location at its start epoch and rejects incomplete coordinates', () => {
    const input = scenario(s, 'CUSTOM')
    expect(initialBodyPosition(input, undefined, s)).toEqual({
      name: input.name,
      jd: input.startJd,
      radius: input.radius,
      p: input.p,
    })
    expect(initialBodyPosition({ ...input, name: 'Renamed' }, input, s)?.name).toBe('Renamed')
    expect(initialBodyPosition(input, input, s)).toBeNull()
    expect(initialBodyPosition({ ...input, p: [NaN, 0, 0] }, input, s)).toBeNull()
    expect(initialBodyPosition({ ...input, startJd: s.endJd + 1 }, input, s)).toBeNull()
  })
  it('uses the selected trajectory and freezes its position and epoch at first contact', () => {
    const field = [fixed('earth', [0, 0, 0])]
    const run = {
      input: small,
      baseline: propagate(small, field, false),
      modified: propagate(small, field, true),
      elapsedMs: 0,
    }
    const after = small.days
    const original = playbackBodyPosition(run, false, after)
    expect(original.jd * DAY).toBeCloseTo(9, 5)
    expect(original.p[0]).toBeCloseTo(-1, 5)
    const altered = playbackBodyPosition(run, true, after)
    expect(altered.jd).toBe(after)
    expect(altered.p[1]).toBeGreaterThan(10)
  })
})
describe('ephemeris', () => {
  it('copies a measured state into a sandbox while preserving unknown physical properties', () => {
    const body = { ...s.bodies.find((b) => b.id === 'apophis')!, massKg: null, radiusKm: null }
    const draft = scenario(s, 'CUSTOM')
    copyBody(draft, body, s)
    expect(draft.p).toEqual(sample(body, s, draft.startJd).p)
    expect(draft.mass).toBeNull()
    expect(draft.radius).toBe(0)
    expect(() => validate(draft, s)).not.toThrow()
  })
  it('separates numbered asteroids from major-body IDs when matching encounters', () => {
    const e = { ...s.encounters[0], designation: '399', target: 'moon' }
    expect(encounterBody(s, e)).toBeUndefined()
    expect(
      involvesBody(
        s.bodies.find((b) => b.id === 'earth')!,
        e,
      ),
    ).toBe(false)
    expect(
      involvesBody(
        s.bodies.find((b) => b.id === 'moon')!,
        e,
      ),
    ).toBe(true)
    expect(encounterBody(s, { ...e, designation: '1' })?.id).toBe('ceres')
  })
  it('reproduces endpoints, velocity and an interior constant-velocity position', () => {
    const a = [2, 3, 4, 0, 1, 2],
      b = [2, 13, 24, 0, 1, 2]
    expect(hermite(a, b, 0, 10).p).toEqual([2, 3, 4])
    expect(hermite(a, b, 1, 10).v).toEqual([0, 1, 2])
    expect(hermite(a, b, 0.5, 10).p).toEqual([2, 8, 14])
  })
  it('rejects extrapolation and maps ecliptic axes consistently', () => {
    expect(() => sample(s.bodies[0], s, s.endJd + 0.001)).toThrow()
    expect(toThree([1, 2, 3])).toEqual([1, 3, -2])
  })
  it('matches independent off-grid evaluations of the same DE421 kernel', () => {
    const truth = JSON.parse(
      readFileSync(new URL('../../../data/de421-holdout.json', import.meta.url), 'utf8'),
    )
    for (const id of ['earth', 'moon', 'mercury']) {
      const e = length(
        sub(
          sample(
            s.bodies.find((b) => b.id === id)!,
            s,
            truth.jd,
          ).p,
          truth.states[id].slice(0, 3),
        ),
      )
      console.log('DE421 holdout', id, e, 'km')
      expect(e).toBeLessThan(0.06)
    }
  })
})
describe('restricted gravity and encounters', () => {
  it('superposes gravity in physical units', () => {
    const env = [fixed('a', [2, 0, 0], 1, 8), fixed('b', [0, 3, 0], 1, 9)]
    expect(
      acceleration(
        [0, 0, 0],
        env,
        env.map((b) => b.at(0)),
      ),
    ).toEqual([2, 1, 0])
  })
  it('bounds circular orbit energy and improves radial error under refinement', () => {
    const mu = 398600.435507,
      r = 12000,
      period = 2 * Math.PI * Math.sqrt(r ** 3 / mu),
      env = [fixed('earth', [0, 0, 0], 6371, mu)],
      central = env.map((b) => b.at(0))
    const check = (n: number) => {
      let x: State = { p: [r, 0, 0], v: [0, Math.sqrt(mu / r), 0] },
        dr = 0,
        de = 0
      for (let i = 0; i < n; i++) {
        x = verlet(x, period / n, env, central, central)
        dr = Math.max(dr, Math.abs(length(x.p) / r - 1))
        de = Math.max(de, Math.abs((length(x.v) ** 2 / 2 - mu / length(x.p)) / (-mu / (2 * r)) - 1))
      }
      return { dr, de }
    }
    const coarse = check(1000),
      fine = check(2000)
    console.log('Circular orbit', coarse, fine)
    expect(coarse.dr).toBeLessThan(0.001)
    expect(coarse.de).toBeLessThan(0.001)
    expect(fine.dr).toBeLessThan(coarse.dr * 0.3)
  })
  it('finds a crossing with both segment endpoints outside and handles a stationary segment', () => {
    expect(segmentMinimum([-10, 0, 0], [10, 0, 0])).toEqual({ u: 0.5, distance: 0 })
    expect(segmentMinimum([0, 3, 0], [0, 3, 0])).toEqual({ u: 0, distance: 3 })
  })
  const env = [fixed('earth', [0, 0, 0])]
  it('stops the trajectory at first surface contact', () => {
    const r = propagate(small, env, false)
    expect(r.impact).toBe('earth')
    expect(r.samples.at(-8)).toBeCloseTo(9, 7)
    expect(r.closest.clearance).toBeCloseTo(0, 6)
  })
  it('detects an initial overlap and the earliest of multiple bodies', () => {
    expect(propagate({ ...small, p: [0, 0, 0] }, env, false).samples.length).toBe(8)
    expect(propagate(small, [...env, fixed('moon', [-4, 0, 0], 0.5)], false).impact).toBe('moon')
  })
  it('measures a non-impact flyby and flags tangent resolution', () => {
    const r = propagate({ ...small, p: [-10, 2, 0] }, env, false)
    expect(r.outcome).toBe('clear')
    expect(r.closest.t).toBeCloseTo(10, 5)
    expect(r.closest.distance).toBeCloseTo(2, 8)
    expect(propagate({ ...small, p: [-10, 1, 0] }, env, false).outcome).toBe('indeterminate')
  })
  it('splits precisely at the velocity impulse and ignores informational mass', () => {
    const a = propagate({ ...small, p: [-10, 3, 0] }, env, true),
      b = propagate({ ...small, p: [-10, 3, 0], mass: 1e20 }, env, true)
    expect(a.samples).toEqual(b.samples)
    expect(pathState(a, 4).p[1]).toBeCloseTo(3, 8)
    expect(a.samples.at(-6)).toBeCloseTo(19, 6)
  })
  for (const id of ['DEMO-FLYBY', 'DEMO-EARTH-IMPACT', 'DEMO-LUNAR-FLYBY'])
    it('classifies ' + id + ' at two step limits', () => {
      const input = scenario(s, id),
        env = sources(s, input.startJd),
        a = propagate(input, env, false),
        b = propagate(input, env, false, () => {}, 900, 0.008)
      console.log(
        id,
        a.outcome,
        a.closest.distance,
        a.closest.t,
        Math.abs(a.closest.distance - b.closest.distance),
      )
      expect(a.outcome).toBe(id.includes('IMPACT') ? 'impact' : 'clear')
      expect(a.outcome).toBe(b.outcome)
      expect(Math.abs(a.closest.distance - b.closest.distance)).toBeLessThan(2)
    })
  it('validates finite state, time coverage, radius and intervention bounds', () => {
    const a = scenario(s, 'DEMO-FLYBY')
    for (const patch of [
      { mass: NaN },
      { startJd: s.endJd },
      { radius: -1 },
      { impulseAt: -1 },
      { v: [Infinity, 0, 0] as Vec },
    ])
      expect(() => validate({ ...a, ...patch }, s)).toThrow()
  })
  it('preserves missing probabilities and formats source fractions once', () => {
    expect(probability(null)).toBe('Unknown')
    expect(probability(0)).toBe('0%')
    expect(probability(0.0001)).toBe('0.01%')
  })
  it('compares a seven-day prediction through the Apophis flyby with archived JPL solution 220', () => {
    const body = s.bodies.find((b) => b.id === 'apophis')!,
      jd = s.encounters.find((e) => e.designation === '99942')!.jd
    const input = scenario(s, 'CUSTOM', jd - 3),
      initial = sample(body, s, input.startJd)
    input.p = initial.p
    input.v = initial.v
    input.radius = 0.17
    const path = propagate(input, sources(s, input.startJd), false)
    const error = length(sub(pathState(path, 7 * DAY).p, sample(body, s, input.startJd + 7).p))
    console.log('Apophis vs SPK 220 after 7 days', error, 'km; minimum', path.closest.distance)
    expect(path.outcome).toBe('clear')
    expect(error).toBeLessThan(35)
  })
  it('compares a seven-day restricted lunar propagation with a held-out DE421 endpoint', () => {
    const moon = s.bodies.find((b) => b.id === 'moon')!,
      input = scenario(s, 'DEMO-FLYBY')
    const initial = sample(moon, s, input.startJd)
    input.p = initial.p
    input.v = initial.v
    const path = propagate(
      input,
      sources(s, input.startJd).filter((b) => b.id !== 'moon'),
      false,
    )
    const error = length(sub(pathState(path, 7 * DAY).p, sample(moon, s, input.startJd + 7).p))
    console.log('Restricted Moon vs DE421 after 7 days', error, 'km')
    expect(error).toBeLessThan(2)
  })
})
