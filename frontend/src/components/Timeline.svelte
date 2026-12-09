<script lang="ts">
  import { Play, Pause, SkipBack, SkipForward, RotateCcw, Clock3 } from '@lucide/svelte'
  import type { Snapshot } from '../types'
  import { ui, bounds, seek } from '../state/console.svelte'
  import { asJD, calendar } from '../engine/units'
  import { dateLabel } from '../services/format'
  let { s }: { s: Snapshot } = $props()
  let limits = $derived(bounds(s)),
    fraction = $derived((ui.jd - limits[0]) / (limits[1] - limits[0] || 1))
  const speeds = [
    [1, '1×'],
    [3600, '1 h/s'],
    [21600, '6 h/s'],
    [86400, '1 d/s'],
    [604800, '7 d/s'],
  ] as const
  function step(dir: number) {
    ui.playing = false
    seek(ui.jd + dir * (ui.route === 'prediction' ? 1 / 24 : 1))
  }
  function play() {
    if (!ui.playing && ui.jd >= limits[1]) seek(limits[0])
    ui.playing = !ui.playing
  }
</script>

<section class="panel timeline" aria-label="Playback timeline">
  <div class="timeline-title">
    <Clock3 size={18} />
    <div>
      <h2>Timeline</h2>
      <small class:playing={ui.playing}>{ui.playing ? 'Playing' : 'Paused'}</small>
    </div>
  </div>
  <div class="transport">
    <button aria-label="Step backward" title="Step backward" onclick={() => step(-1)}
      ><SkipBack size={15} /></button
    ><button class="play" aria-label={ui.playing ? 'Pause' : 'Play'} onclick={play}
      >{#if ui.playing}<Pause size={16} fill="currentColor" />{:else}<Play
          size={16}
          fill="currentColor"
        />{/if}</button
    ><button title="Step forward" aria-label="Step forward" onclick={() => step(1)}
      ><SkipForward size={15} /></button
    >
  </div>
  <div class="time-scrub">
    <input
      type="range"
      aria-label="Timeline scrubber"
      min={limits[0]}
      max={limits[1]}
      step="any"
      value={ui.jd}
      style={'--progress:' + Math.max(0, Math.min(100, fraction * 100)) + '%'}
      oninput={(e) => {
        ui.playing = false
        seek(+e.currentTarget.value)
      }}
    />
    <div class="range-labels">
      <span>{dateLabel(limits[0])}</span><span>{dateLabel(limits[1])}</span>
    </div>
  </div>
  <label class="date-control"
    ><span class="eyebrow">Playback epoch · TDB</span><input
      type="datetime-local"
      aria-label="Playback epoch TDB"
      min={calendar(limits[0]).slice(0, 16)}
      max={calendar(limits[1]).slice(0, 16)}
      value={calendar(ui.jd).slice(0, 16)}
      onchange={(e) => {
        ui.playing = false
        seek(asJD(e.currentTarget.value))
        e.currentTarget.value = calendar(ui.jd).slice(0, 16)
      }}
    /></label
  >
  <div class="speed-control">
    <label class="eyebrow" for="speed">Speed</label><select id="speed" bind:value={ui.speed}
      >{#each speeds as sp}<option value={sp[0]}>{sp[1]}</option>{/each}</select
    >
  </div>
  <button
    class="icon time-reset"
    aria-label="Reset epoch"
    title="Reset epoch"
    onclick={() => {
      ui.playing = false
      seek(ui.route === 'prediction' ? limits[0] : s.epochJd)
    }}><RotateCcw size={15} /></button
  >
</section>
