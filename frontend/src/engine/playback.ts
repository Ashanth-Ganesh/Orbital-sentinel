import type { Path, RunInput, RunResult, Snapshot, State, Vec } from '../types'
import { hermite } from './ephemeris'
import { DAY } from './units'
import { clamp, length } from './vector'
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

export interface TestBodyPosition {
  name: string
  p: Vec
  jd: number
  radius: number
}

/** An unsolved initial condition has a position at exactly one epoch. */
export function initialBodyPosition(
  draft: RunInput | null,
  lastRun: RunInput | undefined,
  snapshot: Snapshot | null,
): TestBodyPosition | null {
  if (!draft || !snapshot) return null
  const { name, p, radius, startJd, target } = draft
  if (
    !Number.isFinite(startJd) ||
    startJd < snapshot.startJd ||
    startJd > snapshot.endJd ||
    !p.every(Number.isFinite) ||
    length(p) > 1e11 ||
    !Number.isFinite(radius) ||
    radius < 0 ||
    radius > 5000
  )
    return null
  if (
    lastRun &&
    name === lastRun.name &&
    startJd === lastRun.startJd &&
    target === lastRun.target &&
    radius === lastRun.radius &&
    p.every((v, i) => v === lastRun.p[i])
  )
    return null
  return { name: name.trim() || 'Custom body', p: [...p], radius, jd: startJd }
}

export function playbackBodyPosition(run: RunResult, modified: boolean, jd: number): TestBodyPosition {
  const path = modified ? run.modified : run.baseline
  const seconds = clamp((jd - run.input.startJd) * DAY, 0, path.samples.at(-8)!)
  return {
    name: run.input.name,
    radius: run.input.radius,
    p: pathState(path, seconds).p,
    jd: run.input.startJd + seconds / DAY,
  }
}
