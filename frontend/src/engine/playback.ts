import type { Path, State, Vec } from '../types'
import { hermite } from './ephemeris'
export const sampleCount = (path: Path) => path.samples.length / 8
export function pathState(path: Path, t: number): State {
  const a = path.samples,
    last = a.length / 8 - 1
  let lo = 0,
    hi = last
  while (hi - lo > 1) {
    const m = (lo + hi) >> 1
    if (a[m * 8] <= t) lo = m
    else hi = m
  }
  const row = (i: number) => Array.from(a.subarray(i * 8 + 1, i * 8 + 7))
  if (t <= a[0] || t >= a[last * 8]) {
    const r = row(t <= a[0] ? 0 : last)
    return { p: r.slice(0, 3) as Vec, v: r.slice(3) as Vec }
  }
  const dt = a[hi * 8] - a[lo * 8]
  return hermite(row(lo), row(hi), (t - a[lo * 8]) / dt, dt)
}
