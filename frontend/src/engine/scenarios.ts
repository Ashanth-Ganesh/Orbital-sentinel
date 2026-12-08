import type { Body, RunInput, Snapshot, Vec } from '../types'
import { sample } from './ephemeris'
import { add } from './vector'
import { DAY } from './units'
export const cases = [
  ['DEMO-FLYBY', 'Earth flyby'],
  ['DEMO-EARTH-IMPACT', 'Earth surface crossing'],
  ['DEMO-LUNAR-FLYBY', 'Lunar flyby'],
  ['CUSTOM', 'Custom body'],
] as const
export function copyBody(draft: RunInput, body: Body, snapshot: Snapshot) {
  const state = sample(body, snapshot, draft.startJd)
  draft.name = 'Sandbox copy · ' + body.name
  draft.p = state.p
  draft.v = state.v
  draft.radius = body.radiusKm ?? 0
  draft.mass = body.massKg
  draft.composition = body.composition ?? 'Unknown'
}

export function scenario(s: Snapshot, id: string, start = s.epochJd): RunInput {
  const lunar = id === 'DEMO-LUNAR-FLYBY',
    target = lunar ? 'moon' : 'earth'
  const jd = Math.max(s.startJd, Math.min(start, s.endJd - 7))
  const body = s.bodies.find((b) => b.id === target)!,
    origin = sample(body, s, jd)
  const offset: Vec = lunar
    ? [-82000, 10000, 1900]
    : [-430000, id === 'DEMO-EARTH-IMPACT' ? 800 : 32000, 1800]
  return {
    name: id === 'CUSTOM' ? 'Custom body' : id,
    startJd: jd,
    days: 7,
    target,
    p: add(origin.p, offset),
    v: add(origin.v, lunar ? [2.4, 0, 0] : [6.8, 0, 0]),
    mass: 2e9,
    radius: 0.08,
    composition: 'Rocky',
    impulse: [0, lunar ? 30 : 110, 0],
    impulseAt: 0.08 * DAY,
  }
}
