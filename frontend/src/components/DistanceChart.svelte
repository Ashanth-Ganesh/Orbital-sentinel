<script lang="ts">
  import type { Path, RunResult } from '../types'
  import { ui, seek } from '../state/console.svelte'
  import { DAY } from '../engine/units'
  import { clamp } from '../engine/vector'
  let { r }: { r: RunResult } = $props()
  let duration = $derived(Math.max(r.baseline.samples.at(-8)!, r.modified.samples.at(-8)!, 1))
  function values(path: Path) {
    return Array.from({ length: path.samples.length / 8 }, (_, i) => path.samples[i * 8 + 7])
  }
  let all = $derived([...values(r.baseline), ...(ui.comparison ? values(r.modified) : [])])
  let lo = $derived(Math.floor(Math.log10(Math.max(0.001, Math.min(...all))))),
    hi = $derived(Math.max(lo + 1, Math.ceil(Math.log10(Math.max(...all)))))
  const y = (n: number) => 59 - ((Math.log10(Math.max(0.001, n)) - lo) / (hi - lo)) * 48
  function points(p: Path) {
    const a = p.samples,
      out = []
    for (let i = 0; i < a.length; i += 8)
      out.push((40 + (a[i] / duration) * 412).toFixed(2) + ',' + y(a[i + 7]).toFixed(2))
    return out.join(' ')
  }
  function pick(frac: number) {
    ui.playing = false
    seek(r.input.startJd + (clamp(frac, 0, 1) * duration) / DAY)
  }
</script>

<div class="chart-box">
  <div class="section-title"><span>Target distance</span><span>km · log scale</span></div>
  <button
    class="chart-hit"
    title="Click the chart to seek. Arrow keys move one percent."
    aria-label="Distance chart, seek timeline"
    onclick={(e) => {
      const box = e.currentTarget.getBoundingClientRect()
      pick(e.detail ? (((e.clientX - box.left) / box.width) * 460 - 40) / 412 : 0.5)
    }}
    onkeydown={(e) => {
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        e.preventDefault()
        pick(((ui.jd - r.input.startJd) * DAY) / duration + (e.key === 'ArrowLeft' ? -0.01 : 0.01))
      }
    }}
  >
    <svg viewBox="0 0 460 77" preserveAspectRatio="none" aria-hidden="true"
      >{#each [lo, (lo + hi) / 2, hi] as value}<line
          x1="40"
          x2="452"
          y1={y(10 ** value)}
          y2={y(10 ** value)}
          stroke="#283548"
          stroke-width=".75"
        /><text x="1" y={y(10 ** value) + 3}>{(10 ** value).toExponential(0).replace('+', '')}</text
        >{/each}
      <polyline
        points={points(r.baseline)}
        fill="none"
        stroke="#6cdbe0"
        stroke-width="1.8"
        vector-effect="non-scaling-stroke"
      />{#if ui.comparison}<polyline
          points={points(r.modified)}
          fill="none"
          stroke="#bd98fa"
          stroke-dasharray="4 3"
          stroke-width="1.6"
          vector-effect="non-scaling-stroke"
        />{/if}
      <line
        x1={40 + clamp(((ui.jd - r.input.startJd) * DAY) / duration, 0, 1) * 412}
        x2={40 + clamp(((ui.jd - r.input.startJd) * DAY) / duration, 0, 1) * 412}
        y1="7"
        y2="60"
        stroke="#e7eef6"
        stroke-dasharray="2 3"
      /><text x="40" y="74">0 d</text><text x="451" y="74" text-anchor="end"
        >{+(duration / DAY).toFixed(2)} d</text
      ></svg
    >
  </button>
</div>
