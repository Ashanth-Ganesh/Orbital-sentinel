export type Vec = [number, number, number]
export type State = { p: Vec; v: Vec }
export type Route = 'explore' | 'alerts' | 'prediction'
export interface Body {
  id: string
  name: string
  designation: string
  kind: 'Planet' | 'Moon' | 'Star' | 'Asteroid' | 'Dwarf planet'
  classification: string
  radiusKm: number | null
  massKg: number | null
  gm: number | null
  composition: string | null
  periodDays: number | null
  tilt: number | null
  ephemeris: string
  samples: number[][]
  detailTrack?: { startJd: number; stepDays: number; samples: number[][] } | null
}
export interface Encounter {
  id: string
  designation: string
  name: string
  target: string
  jd: number
  distanceKm: number
  minKm: number | null
  maxKm: number | null
  speed: number | null
  timeUncertainty: string | null
  orbitId: string | null
  diameterKm: number | null
}
export interface Risk {
  designation: string
  probability: number
  years: string
  solutions: number
  torino: number | null
  lastObservation: string | null
}
export interface ObserverWindow {
  startJd: number
  endJd: number
  stepDays: number
  source: string
  sites: Record<
    string,
    { latitude: number; longitude: number; bodies: Record<string, (number | null)[][]> }
  >
}
export interface Snapshot {
  schema: 1
  label: string
  startJd: number
  endJd: number
  epochJd: number
  stepDays: number
  assembledAt: string
  fetchedAt: string | null
  stale?: boolean
  status: 'archive' | 'cached'
  frame: 'SSB_ECLIPJ2000'
  bodies: Body[]
  encounters: Encounter[]
  risks: Risk[]
  riskStatus: string
  provenance: Record<string, string>
  observer?: ObserverWindow | null
}
export interface RunInput {
  name: string
  startJd: number
  days: number
  target: 'earth' | 'moon'
  p: Vec
  v: Vec
  mass: number | null
  radius: number
  composition: string
  impulse: Vec
  impulseAt: number
}
export interface Approach {
  t: number
  distance: number
  clearance: number
  speed: number
  p: Vec
}
export interface Path {
  /** Rows: relative seconds, barycentric x,y,z, vx,vy,vz, target center distance. */
  samples: Float64Array
  closest: Approach
  impact: string | null
  outcome: 'clear' | 'impact' | 'indeterminate'
  steps: number
}
export interface RunResult {
  input: RunInput
  baseline: Path
  modified: Path
  elapsedMs: number
}
export type ToWorker =
  { type: 'run'; id: number; snapshot: Snapshot; input: RunInput } | { type: 'cancel'; id: number }
export type FromWorker =
  | { type: 'progress'; id: number; progress: number }
  | { type: 'error'; id: number; message: string }
  | { type: 'result'; id: number; result: RunResult }
