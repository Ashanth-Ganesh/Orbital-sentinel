import type { FromWorker, RunInput, Snapshot } from '../types'
import { resources, ui, camera, seek } from './console.svelte'
import { scenario } from '../engine/scenarios'
import { validate } from '../engine/physics'
import { initialBodyPosition } from '../engine/playback'
import { DAY } from '../engine/units'
export const prediction = $state({
  preset: 'DEMO-FLYBY',
  draft: null as RunInput | null,
  running: false,
  progress: 0,
  error: '',
  message: '',
  signature: '',
})
const preview = $derived(
  initialBodyPosition(prediction.draft, resources.result?.input, resources.snapshot),
)
export function getBodyPreview() {
  return preview
}
export function getViewTarget() {
  return (
    (preview ? prediction.draft?.target : resources.result?.input.target) ??
    prediction.draft?.target ??
    'earth'
  )
}
let task: Worker | null = null,
  serial = 0
export function cancel(announce = true) {
  serial++
  task?.terminate()
  task = null
  prediction.running = false
  if (announce) prediction.message = 'Run canceled. Previous results retained.'
}
export function choose(s: Snapshot, id: string, jd = ui.jd) {
  cancel(false)
  prediction.preset = id
  prediction.draft = scenario(s, id, jd)
  prediction.error = ''
  prediction.message = ''
}
export function run(s: Snapshot) {
  if (!prediction.draft) return
  const input = $state.snapshot(prediction.draft)
  prediction.error = ''
  prediction.message = ''
  try {
    validate(input, s)
  } catch (e) {
    prediction.error = e instanceof Error ? e.message : 'Invalid input'
    return
  }
  cancel(false)
  const id = serial
  prediction.running = true
  prediction.progress = 0
  ui.playing = false
  let worker: Worker
  try {
    worker = new Worker(new URL('../workers/simulation.worker.ts', import.meta.url), { type: 'module' })
  } catch (error) {
    prediction.running = false
    prediction.error = error instanceof Error ? error.message : 'Worker unavailable'
    return
  }
  task = worker
  const finish = () => {
    worker.terminate()
    task = null
    prediction.running = false
  }
  worker.onmessage = (ev: MessageEvent<FromWorker>) => {
    const m = ev.data
    if (m.id !== serial) return
    if (m.type === 'progress') {
      prediction.progress = m.progress
      return
    }
    finish()
    if (m.type === 'error') {
      prediction.error = m.message
      return
    }
    resources.result = m.result
    prediction.signature = JSON.stringify(input)
    const duration = Math.max(m.result.baseline.samples.at(-8)!, m.result.modified.samples.at(-8)!)
    ui.bounds = [input.startJd, input.startJd + duration / DAY]
    prediction.progress = 1
    if (ui.route === 'prediction') {
      seek(input.startJd + (ui.comparison ? m.result.modified : m.result.baseline).closest.t / DAY)
      camera(ui.trackTestBody ? 'track-test-body' : 'reset')
    }
  }
  worker.onerror = (e) => {
    if (id === serial) {
      finish()
      prediction.error = e.message || 'Worker unavailable'
    }
  }
  try {
    worker.postMessage({ type: 'run', id, snapshot: s, input })
  } catch (error) {
    finish()
    prediction.error = error instanceof Error ? error.message : 'Could not start the worker'
  }
}
export function initialize(s: Snapshot) {
  if (!prediction.draft) choose(s, 'DEMO-FLYBY', ui.jd)
  if (!resources.result && !prediction.running) run(s)
}
export function resetPrediction(s: Snapshot) {
  choose(s, 'DEMO-FLYBY', s.epochJd)
  ui.comparison = true
  ui.frame = 'Target-relative'
  ui.trackTestBody = false
  run(s)
}
