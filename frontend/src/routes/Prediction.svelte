<script lang="ts">
  import { onMount } from 'svelte'
  import {
    SlidersHorizontal,
    RotateCcw,
    Play,
    Square,
    ChevronDown,
    GitCompareArrows,
    Waypoints,
  } from '@lucide/svelte'
  import type { Snapshot } from '../types'
  import { resources, ui, camera } from '../state/console.svelte'
  import {
    prediction,
    choose,
    initialize,
    run,
    cancel,
    resetPrediction,
  } from '../state/prediction.svelte'
  import { cases, copyBody } from '../engine/scenarios'
  import { asJD, calendar } from '../engine/units'
  import { km, num } from '../services/format'
  let { s }: { s: Snapshot } = $props()
  let d = $derived(prediction.draft),
    r = $derived(resources.result),
    stale = $derived(r && JSON.stringify(d) !== prediction.signature)
  let advanced = $state(false)
  onMount(() => {
    initialize(s)
  })
  function preset(id: string) {
    choose(s, id, ui.jd)
    if (id.startsWith('copy:')) {
      const b = s.bodies.find((b) => b.id === id.slice(5))!
      copyBody(prediction.draft!, b, s)
      advanced = true
    }
    if (id === 'CUSTOM') advanced = true
    camera('track-test-body')
  }
  function setEpoch(date: string) {
    if (!d) return
    d.startJd = date ? asJD(date) : NaN
  }
</script>

<section class="panel control-panel">
  <div class="panel-head">
    <h2><SlidersHorizontal size={16} />Prediction controls</h2>
    <button
      class="plain"
      aria-label="Reset simulation"
      title="Reset simulation"
      onclick={() => {
        advanced = false
        resetPrediction(s)
      }}><RotateCcw size={14} /></button
    >
  </div>
  {#if d}<div class="side-scroll control-scroll">
      <div class="control-group">
        <div class="section-title"><span>Scenario</span><span class="violet">Simulated</span></div>
        <label class="field"
          >Test body<select value={prediction.preset} onchange={(e) => preset(e.currentTarget.value)}
            >{#each cases as c}<option value={c[0]}>{c[1]}</option
              >{/each}{#each s.bodies.filter((b) => b.kind === 'Asteroid' || b.kind === 'Dwarf planet') as b}<option
                value={'copy:' + b.id}>Copy {b.name}</option
              >{/each}</select
          ></label
        >
        <div class="two-fields">
          <label class="field"
            >Target<select bind:value={d.target}
              ><option value="earth">Earth</option><option value="moon">Moon</option></select
            ></label
          ><label class="field"
            >Horizon<select bind:value={d.days}
              >{#each [7, 30, 90, 365] as days}<option value={days}>{days} days</option>{/each}</select
            ></label
          >
        </div>
        <label class="field"
          >Start epoch · TDB<input
            type="datetime-local"
            min={calendar(s.startJd).slice(0, 16)}
            max={calendar(s.endJd).slice(0, 16)}
            value={Number.isFinite(d.startJd) ? calendar(d.startJd).slice(0, 16) : ''}
            onchange={(e) => setEpoch(e.currentTarget.value)}
          /></label
        >
        <button class="advanced-toggle" aria-expanded={advanced} onclick={() => (advanced = !advanced)}
          ><span>Initial state &amp; physical properties</span><ChevronDown
            size={13}
            class={advanced ? 'flipped' : ''}
          /></button
        >
        {#if advanced}<div class="advanced">
            <label class="field">Body name<input type="text" bind:value={d.name} maxlength="70" /></label
            >
            {#each ['p', 'v'] as key}<div class="field">
                {key === 'p' ? 'Barycentric position (km)' : 'Barycentric velocity (km/s)'}
                <div class="axis-fields">
                  {#each ['X', 'Y', 'Z'] as axis, i}<label
                      >{axis}<input
                        type="number"
                        step="any"
                        aria-label={(key === 'p' ? 'Position ' : 'Velocity ') + axis}
                        bind:value={d[key as 'p' | 'v'][i]}
                      /></label
                    >{/each}
                </div>
              </div>{/each}
            <div class="two-fields">
              <label class="field"
                >Mass (kg)<input
                  type="number"
                  step="any"
                  min="0"
                  placeholder="Unknown"
                  bind:value={d.mass}
                /></label
              ><label class="field"
                >Radius (km)<input
                  type="number"
                  step="any"
                  min="0"
                  max="5000"
                  bind:value={d.radius}
                /></label
              >
            </div>
            <label class="field"
              >Composition<input type="text" maxlength="80" bind:value={d.composition} /></label
            >
            <p class="note">
              Mass and composition are descriptive. Zero radius models a point particle.
            </p>
          </div>{/if}
      </div>
      <div class="control-group">
        <div class="section-title"><span><Waypoints size={13} />Velocity intervention</span></div>
        <div class="field">
          Δv vector (m/s)
          <div class="axis-fields">
            {#each ['X', 'Y', 'Z'] as axis, i}<label
                >{axis}<input
                  type="number"
                  step="any"
                  aria-label={'Delta v ' + axis + ' (m/s)'}
                  bind:value={d.impulse[i]}
                /></label
              >{/each}
          </div>
        </div>
        <label class="field"
          >Time after start (hours)<input
            type="number"
            min="0"
            max={d.days * 24}
            step="any"
            value={d.impulseAt / 3600}
            oninput={(e) => d && (d.impulseAt = e.currentTarget.valueAsNumber * 3600)}
          /></label
        >
      </div>
      <div class="control-group">
        <div class="section-title"><span>View options</span></div>
        <label class="inline-field"
          >Camera frame<select
            bind:value={ui.frame}
            onchange={() => camera(ui.trackTestBody ? 'track-test-body' : 'reset')}
            ><option>Target-relative</option><option>Heliocentric</option></select
          ></label
        >
        <label class="inline-field"
          >Compare modified path<input
            type="checkbox"
            role="switch"
            bind:checked={ui.comparison}
          /></label
        >
      </div>
      {#if r}<div class="control-group comparison-values">
          <div class="section-title">
            <span><GitCompareArrows size={13} />Encounter comparison</span>
          </div>
          <dl class="properties">
            <div>
              <dt>Baseline center distance</dt>
              <dd>{km(r.baseline.closest.distance)}</dd>
            </div>
            {#if ui.comparison}<div>
                <dt>Modified center distance</dt>
                <dd>{km(r.modified.closest.distance)}</dd>
              </div>{/if}
            <div>
              <dt>Surface clearance</dt>
              <dd>{km((ui.comparison ? r.modified : r.baseline).closest.clearance)}</dd>
            </div>
          </dl>
        </div>{/if}
    </div>
    <div class="run-footer" aria-live="polite">
      {#if prediction.error}<p class="warning">{prediction.error}</p>{:else if prediction.running}<p>
          Computing · {Math.round(prediction.progress * 100)}%
        </p>{:else if stale}<p class="warning">
          Parameters changed · results from previous run
        </p>{:else if prediction.message}<p>{prediction.message}</p>{:else if r}<p>
          Completed in {num(r.elapsedMs)} ms · dedicated worker
        </p>{/if}
      {#if prediction.running}<button onclick={() => cancel()}><Square size={14} />Cancel run</button
        >{:else}<button class="run-button" onclick={() => run(s)}
          ><Play size={14} fill="currentColor" />Run prediction</button
        >{/if}
    </div>{/if}
</section>
