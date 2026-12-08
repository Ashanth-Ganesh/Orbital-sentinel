import type { ToWorker, FromWorker } from '../types'
import { propagate, sources, validate } from '../engine/physics'
self.onmessage = (e: MessageEvent<ToWorker>) => {
  const m = e.data
  if (m.type !== 'run') return
  const send = (msg: FromWorker, transfer: Transferable[] = []) => self.postMessage(msg, { transfer })
  try {
    validate(m.input, m.snapshot)
    const env = sources(m.snapshot, m.input.startJd),
      start = performance.now()
    let last = -Infinity
    const progress = (fraction: number) => {
      if (performance.now() - last >= 100) {
        send({ type: 'progress', id: m.id, progress: fraction })
        last = performance.now()
      }
    }
    const baseline = propagate(m.input, env, false, (p) => progress(p * 0.5))
    const modified = propagate(m.input, env, true, (p) => progress(0.5 + p * 0.5))
    const result = { input: m.input, baseline, modified, elapsedMs: performance.now() - start }
    send({ type: 'result', id: m.id, result }, [
      baseline.samples.buffer as ArrayBuffer,
      modified.samples.buffer as ArrayBuffer,
    ])
  } catch (error) {
    send({
      type: 'error',
      id: m.id,
      message: error instanceof Error ? error.message : 'Propagation failed',
    })
  }
}
