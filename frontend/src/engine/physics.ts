import type { Approach, Path, RunInput, Snapshot, State, Vec } from '../types'
import { DAY, mpsToKmps } from './units'
import { add, clamp, dot, length, mul, sub } from './vector'
import { hermite, sampleSeconds } from './ephemeris'

export interface Source {
  id: string
  gm: number
  radius: number
  at: (t: number) => State
}
export function sources(s: Snapshot, jd: number): Source[] {
  const offset = (jd - s.startJd) * DAY
  return s.bodies
    .filter((b) => b.gm !== null)
    .map((b) => ({
      id: b.id,
      gm: b.gm!,
      radius: b.radiusKm ?? 0,
      at: (t) => sampleSeconds(b, s, offset + t),
    }))
}
export function validate(input: RunInput, s: Snapshot) {
  const { p, v, impulse, mass, radius, days, startJd, impulseAt } = input
  if (![...p, ...v, ...impulse, radius, days, startJd, impulseAt].every(Number.isFinite))
    throw Error('Enter finite numbers for every state and impulse component.')
  if (!input.name.trim() || !['earth', 'moon'].includes(input.target))
    throw Error('Choose a target and give the simulated body a name.')
  if (![7, 30, 90, 365].includes(days) || startJd < s.startJd || startJd + days > s.endJd)
    throw Error('The full simulation interval must fit inside the ephemeris coverage.')
  if (mass != null && (!Number.isFinite(mass) || mass <= 0 || mass > 1e25))
    throw Error('Enter a positive mass up to 10²⁵ kg, or leave it unknown.')
  if (radius < 0 || radius > 5000) throw Error('Enter a radius from 0 to 5,000 km.')
  if (length(v) > 300 || length(p) > 1e11)
    throw Error('The sandbox supports barycentric speeds up to 300 km/s and distances up to 10¹¹ km.')
  if (length(impulse) > 10000) throw Error('The total velocity change must be at most 10,000 m/s.')
  if (impulseAt < 0 || impulseAt > days * DAY) throw Error('The intervention must fall within the run.')
}
export function acceleration(p: Vec, env: Source[], states: State[]): Vec {
  const a: Vec = [0, 0, 0]
  for (let i = 0; i < env.length; i++) {
    const d = sub(states[i].p, p)
    if (!env[i].gm) continue
    const r2 = dot(d, d)
    if (r2 === 0) throw Error('Singular gravity evaluation')
    const k = env[i].gm / (r2 * Math.sqrt(r2))
    for (let axis = 0; axis < 3; axis++) a[axis] += d[axis] * k
  }
  return a
}
export function verlet(x: State, h: number, env: Source[], start: State[], end: State[]): State {
  const a = acceleration(x.p, env, start),
    p = add(add(x.p, mul(x.v, h)), mul(a, 0.5 * h * h))
  const b = acceleration(p, env, end)
  return { p, v: add(x.v, mul(add(a, b), 0.5 * h)) }
}
export function segmentMinimum(a: Vec, b: Vec) {
  const d = sub(b, a),
    den = dot(d, d),
    u = den ? clamp(-dot(a, d) / den, 0, 1) : 0
  return { u, distance: length(add(a, mul(d, u))) }
}
function dense(a: State, b: State, u: number, dt: number) {
  return hermite([...a.p, ...a.v], [...b.p, ...b.v], u, dt)
}
function minimum(fn: (u: number) => number) {
  let a = 0,
    b = 1
  // Ternary refinement on a short, locally smooth interval; endpoints remain candidates.
  for (let i = 0; i < 31; i++) {
    const l = (2 * a + b) / 3,
      r = (a + 2 * b) / 3
    if (fn(l) < fn(r)) b = r
    else a = l
  }
  return [0, (a + b) / 2, 1].reduce((best, u) => (fn(u) < fn(best) ? u : best), 0)
}
const relative = (a: State, b: State): State => ({ p: sub(a.p, b.p), v: sub(a.v, b.v) })
export function propagate(
  input: RunInput,
  env: Source[],
  modified: boolean,
  report = (fraction: number) => {
    void fraction
  },
  maxStep = 1800,
  tolerance = 0.025,
): Path {
  const target = env.findIndex((b) => b.id === input.target)
  if (target < 0) throw Error('Target ephemeris unavailable')
  const duration = input.days * DAY,
    deadline = performance.now() + 65000
  let t = 0,
    x: State = { p: [...input.p], v: [...input.v] },
    stepCount = 0,
    applied = !modified,
    limited = false
  let impact: string | null = null,
    states = env.map((b) => b.at(0)),
    nextDisplay = 0
  const rows: number[][] = []
  const surface = (i: number) => env[i].radius + input.radius
  function measure(obj: State, body: State, time: number): Approach {
    const q = relative(obj, body),
      d = length(q.p)
    return { t: time, p: [...obj.p], distance: d, clearance: d - surface(target), speed: length(q.v) }
  }
  let closest = measure(x, states[target], 0)
  let closestVelocity: Vec = [...x.v]
  function record(time: number, st: State, body: State) {
    rows.push([time, ...st.p, ...st.v, length(sub(st.p, body.p))])
  }
  function impulse() {
    x = { p: x.p, v: add(x.v, mul(input.impulse, mpsToKmps(1))) }
    applied = true
  }
  if (!applied && input.impulseAt === 0) impulse()
  record(t, x, states[target])
  nextDisplay = duration / 1300
  for (let i = 0; i < env.length; i++)
    if (length(sub(x.p, states[i].p)) <= surface(i)) {
      impact = env[i].id
      break
    }
  while (!impact && t < duration - 1e-8) {
    if (++stepCount > 600000 || performance.now() > deadline)
      throw Error('Integration budget reached. Shorten the horizon or change the initial state.')
    let h = Math.min(maxStep, duration - t),
      near = false
    for (let i = 0; i < env.length; i++) {
      const d = length(sub(x.p, states[i].p)),
        v = length(sub(x.v, states[i].v))
      if (d < Math.max(500000, surface(i) * 12)) near = true
      h = Math.min(
        h,
        Math.max(0.02, (0.09 * d) / Math.max(v, 0.001)),
        Math.max(0.02, 0.09 * Math.sqrt(d ** 3 / Math.max(env[i].gm, 0.00001))),
      )
    }
    if (!applied) h = Math.min(h, input.impulseAt - t)
    if (h < 1e-8) {
      if (!applied) {
        impulse()
        continue
      }
      break
    }
    let end: State[],
      next: State,
      err = 0
    for (;;) {
      end = env.map((b) => b.at(t + h))
      next = verlet(x, h, env, states, end)
      if (!near) break
      const middle = env.map((b) => b.at(t + h / 2)),
        half = verlet(x, h / 2, env, states, middle)
      const refined = verlet(half, h / 2, env, middle, end)
      err = length(sub(next.p, refined.p)) / 3
      if (err <= tolerance || h <= 0.02) {
        if (err > tolerance) limited = true
        next = refined
        break
      }
      h /= 2
    }
    if (![...next.p, ...next.v].every(Number.isFinite)) throw Error('Nonfinite numerical state')
    let stop = 1,
      hit: string | null = null
    const examine = (i: number, upper: number, closestOnly: boolean) => {
      const q0 = relative(x, states[i]),
        q1 = relative(next, end[i]),
        seg = segmentMinimum(q0.p, q1.p)
      const curve = (h * (length(sub(q1.v, q0.v)) + 0.000001)) / 4 + err + tolerance
      const threshold = closestOnly ? closest.distance : surface(i)
      if (seg.distance - curve > threshold) return
      const get = (u: number) => dense(q0, q1, u, h)
      const dist = (u: number) => length(get(u).p)
      const u = minimum((f) => dist(f * upper)) * upper,
        d = dist(u)
      if (closestOnly) {
        if (d < closest.distance) {
          const st = dense(x, next, u, h)
          closestVelocity = st.v
          closest = {
            t: t + u * h,
            p: st.p,
            distance: d,
            clearance: d - surface(target),
            speed: length(get(u).v),
          }
        }
      } else if (d < surface(i) - Math.max(err, 1e-7)) {
        let lo = 0,
          hi = u
        for (let k = 0; k < 38; k++) {
          const mid = (lo + hi) / 2
          if (dist(mid) > surface(i)) lo = mid
          else hi = mid
        }
        if (hi <= stop) {
          stop = hi
          hit = env[i].id
        }
      } else if (Math.abs(d - surface(i)) <= Math.max(tolerance, err)) {
        limited = true
      }
    }
    for (let i = 0; i < env.length; i++) examine(i, 1, false)
    examine(target, stop, true)
    if (hit) {
      impact = hit
      x = dense(x, next, stop, h)
      t += h * stop
      states = env.map((b) => b.at(t))
      record(t, x, states[target])
      break
    }
    t += h
    x = next
    states = end
    const atImpulse = !applied && Math.abs(t - input.impulseAt) < 1e-7
    if (atImpulse) impulse()
    if (t >= nextDisplay || atImpulse || t >= duration - 1e-8) {
      record(t, x, states[target])
      nextDisplay = Math.max(nextDisplay, t + duration / 1300)
    }
    if (stepCount % 64 === 0) report(t / duration)
  }
  // Preserve the numerical minimum at full precision in the independently sampled display path.
  if (closest.t > 0 && closest.t < t && !rows.some((r) => Math.abs(r[0] - closest.t) < 1e-5)) {
    const index = rows.findIndex((r) => r[0] > closest.t)
    if (index > 0) rows.splice(index, 0, [closest.t, ...closest.p, ...closestVelocity, closest.distance])
  }
  return {
    samples: Float64Array.from(rows.flat()),
    closest,
    impact,
    outcome: impact ? 'impact' : limited ? 'indeterminate' : 'clear',
    steps: stepCount,
  }
}
