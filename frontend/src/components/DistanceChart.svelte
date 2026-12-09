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
  // Draw at the chart's real pixel size so that text and lines are never stretched.
  let width = $state(460),
    height = $state(77)
  const left = 40,
    top = 11
  let right = $derived(width - 8),
    bottom = $derived(height - 18)
  const x = (frac: number) => left + frac * (right - left)
  const y = (n: number) =>
    bottom - ((Math.log10(Math.max(0.001, n)) - lo) / (hi - lo)) * (bottom - top)
  let now = $derived(x(clamp(((ui.jd - r.input.startJd) * DAY) / duration, 0, 1)))
  function points(p: Path) {
    const a = p.samples,
      out = []
    for (let i = 0; i < a.length; i += 8)
      out.push(x(a[i] / duration).toFixed(2) + ',' + y(a[i + 7]).toFixed(2))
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
    bind:clientWidth={width}
    bind:clientHeight={height}
    title="Click the chart to seek. Arrow keys move one percent."
    aria-label="Distance chart, seek timeline"
    onclick={(e) => {
      const box = e.currentTarget.getBoundingClientRect()
      pick(e.detail ? (e.clientX - box.left - left) / (right - left) : 0.5)
    }}
    onkeydown={(e) => {
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        e.preventDefault()
        pick(((ui.jd - r.input.startJd) * DAY) / duration + (e.key === 'ArrowLeft' ? -0.01 : 0.01))
      }
    }}
  >
    <svg viewBox="0 0 {width} {height}" aria-hidden="true"
      >{#each [lo, (lo + hi) / 2, hi] as value}<line
          x1={left}
          x2={right}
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
        x1={now}
        x2={now}
        y1={top - 4}
        y2={bottom + 1}
        stroke="#e7eef6"
        stroke-dasharray="2 3"
      /><text x={left} y={height - 3}>0 d</text><text x={right} y={height - 3} text-anchor="end"
        >{+(duration / DAY).toFixed(2)} d</text
      ></svg
    >
  </button>
</div>