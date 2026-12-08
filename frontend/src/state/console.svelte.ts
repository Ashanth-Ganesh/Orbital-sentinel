import type { Body, Encounter, Route, RunResult, Snapshot } from '../types'
import { clamp } from '../engine/vector'
import { DAY } from '../engine/units'
import { encounterBody } from '../services/encounters'
export type Layers = {
  planets: boolean
  moons: boolean
  asteroids: boolean
  belt: boolean
  labels: boolean
  orbits: boolean
  predictions: boolean
}
export const defaults: Layers = {
  planets: true,
  moons: true,
  asteroids: true,
  belt: true,
  labels: true,
  orbits: true,
  predictions: true,
}
export const ui = $state({
  route: 'explore' as Route,
  selected: 'earth',
  eventId: '',
  alertKind: 'approaches' as 'approaches' | 'risks',
  jd: 0,
  playing: false,
  speed: 21600,
  backend: 'Initializing',
  fps: 0,
  diagnostics: false,
  device: '',
  quality: 'Medium',
  scale: 'Illustrative',
  encounterScale: 'Physical',
  layers: { ...defaults },
  cameraAction: { kind: 'reset', seq: 0 },
  follow: false,
  trackTestBody: false,
  settings: false,
  mobilePanel: 'view',
  comparison: true,
  frame: 'Target-relative',
  bounds: null as [number, number] | null,
})
// Snapshots and transferred buffers are immutable; the renderer reads their numeric arrays directly.
// A stable object with raw properties allows one assignment per complete data load or run.
export class Resources {
  snapshot = $state.raw<Snapshot | null>(null)
  result = $state.raw<RunResult | null>(null)
}
export const resources = new Resources()
export const selectedBody = (s: Snapshot): Body =>
  s.bodies.find((b) => b.id === ui.selected) ?? s.bodies[0]
export function setSnapshot(s: Snapshot) {
  resources.snapshot = s
  resources.result = null
  ui.bounds = null
  ui.jd = s.epochJd
  ui.eventId = (s.encounters.find((e) => encounterBody(s, e)) ?? s.encounters[0])?.id ?? ''
  ui.selected = 'earth'
  ui.playing = false
  ui.trackTestBody = false
  camera('reset')
}
export function navigate(route: Route) {
  location.hash = route
  enter(route)
}
export function enter(route: Route) {
  if (route === ui.route) return
  ui.route = route
  ui.playing = false
  ui.follow = false
  ui.mobilePanel = 'view'
  camera(route === 'prediction' && ui.trackTestBody ? 'track-test-body' : 'reset')
  const r = resources.result
  if (route === 'prediction' && r)
    seek(Math.max(r.input.startJd, Math.min(ui.jd, r.input.startJd + r.input.days)))
  if (route === 'alerts') {
    const e = resources.snapshot?.encounters.find((e) => e.id === ui.eventId)
    if (e) selectEvent(e)
  }
}
export function camera(kind: string) {
  ui.cameraAction = { kind, seq: ui.cameraAction.seq + 1 }
  if (kind === 'reset') {
    ui.follow = false
    if (ui.route === 'prediction') ui.trackTestBody = false
  }
  if (kind === 'track-test-body') ui.trackTestBody = true
}
export function selectBody(id: string) {
  ui.selected = id
  if (ui.follow) camera('focus')
}
export function selectEvent(e: Encounter) {
  ui.eventId = e.id
  ui.jd = e.jd
  ui.playing = false
  camera('reset')
}
export function bounds(s: Snapshot): [number, number] {
  return ui.route === 'prediction' && ui.bounds ? ui.bounds : [s.startJd, s.endJd]
}
export function seek(jd: number) {
  const s = resources.snapshot
  if (!s || !Number.isFinite(jd)) return
  const [lo, hi] = bounds(s)
  ui.jd = clamp(jd, lo, hi)
}
export function tick(seconds: number) {
  const s = resources.snapshot
  if (!s || !ui.playing) return
  const [, hi] = bounds(s)
  seek(ui.jd + (Math.min(0.5, seconds) * ui.speed) / DAY)
  if (ui.jd >= hi) ui.playing = false
}
export function restore() {
  try {
    const x = JSON.parse(localStorage.getItem('orbital-preferences') ?? '{}')
    if (['Low', 'Medium', 'High'].includes(x.quality)) ui.quality = x.quality
    if (['Illustrative', 'Physical'].includes(x.scale)) ui.scale = x.scale
    if (['Illustrative', 'Physical'].includes(x.encounterScale)) ui.encounterScale = x.encounterScale
    for (const k of Object.keys(defaults) as (keyof Layers)[])
      if (typeof x.layers?.[k] === 'boolean') ui.layers[k] = x.layers[k]
    ui.diagnostics = x.diagnostics === true
  } catch {
    /* Storage is optional on restricted browsers. */
  }
}
export function persist() {
  try {
    localStorage.setItem(
      'orbital-preferences',
      JSON.stringify({
        quality: ui.quality,
        scale: ui.scale,
        encounterScale: ui.encounterScale,
        layers: ui.layers,
        diagnostics: ui.diagnostics,
      }),
    )
  } catch {
    /* private storage */
  }
}
