import type { Body, Snapshot, State, Vec } from '../types'
import { DAY } from './units'
import { add, cross, dot, length, mul, sub, unit } from './vector'

/** Cubic Hermite with endpoint velocities in km/s and physical step in seconds. */
export function hermite(a: number[], b: number[], u: number, dt: number): State {
  const s = u * u,
    c = s * u
  const p: Vec = [0, 0, 0],
    v: Vec = [0, 0, 0]
  for (let i = 0; i < 3; i++) {
    // Difference form avoids cancellation of large barycentric offsets.
    const d = b[i] - a[i]
    p[i] = a[i] + (3 * s - 2 * c) * d + dt * ((c - 2 * s + u) * a[i + 3] + (c - s) * b[i + 3])
    v[i] = ((6 * u - 6 * s) * d) / dt + (3 * s - 4 * u + 1) * a[i + 3] + (3 * s - 2 * u) * b[i + 3]
  }
  return { p, v }
}
export function sampleSeconds(b: Body, s: Pick<Snapshot, 'stepDays'>, seconds: number): State {
  const dt = s.stepDays * DAY,
    k = seconds / dt,
    last = b.samples.length - 1
  if (!Number.isFinite(k) || k < -1e-8 || k > last + 1e-8)
    throw new Error('Time outside ephemeris coverage')
  const i = Math.max(0, Math.min(last - 1, Math.floor(k)))
  return hermite(b.samples[i], b.samples[i + 1], Math.min(1, Math.max(0, k - i)), dt)
}
export function sample(b: Body, s: Snapshot, jd: number): State {
  const track = b.detailTrack
  if (track) {
    const k = (jd - track.startJd) / track.stepDays,
      last = track.samples.length - 1
    if (k >= 0 && k <= last) {
      const i = Math.min(last - 1, Math.floor(k))
      return hermite(track.samples[i], track.samples[i + 1], k - i, track.stepDays * DAY)
    }
  }
  return sampleSeconds(b, s, (jd - s.startJd) * DAY)
}
export function relative(a: State, b: State): State {
  return { p: sub(a.p, b.p), v: sub(a.v, b.v) }
}
export function orbit(s: State, mu: number, count = 224): Vec[] {
  const h = cross(s.p, s.v),
    evec = sub(mul(cross(s.v, h), 1 / mu), unit(s.p)),
    e = length(evec)
  if (e >= 1 || !Number.isFinite(e) || !length(h)) return []
  const major = e > 1e-7 ? unit(evec) : unit(s.p),
    minor = unit(cross(h, major)),
    par = dot(h, h) / mu
  return Array.from({ length: count + 1 }, (_, i) => {
    const a = (2 * Math.PI * i) / count,
      r = par / (1 + e * Math.cos(a))
    return add(mul(major, r * Math.cos(a)), mul(minor, r * Math.sin(a)))
  })
}
