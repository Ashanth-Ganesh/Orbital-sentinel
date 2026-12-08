<script lang="ts">
  import { Activity, LocateFixed } from '@lucide/svelte'
  import { resources, ui, seek } from '../state/console.svelte'
  import { prediction } from '../state/prediction.svelte'
  import { km, dateLabel, clockLabel } from '../services/format'
  import { DAY } from '../engine/units'
  import DistanceChart from './DistanceChart.svelte'
  let r = $derived(resources.result),
    p = $derived(r ? (ui.comparison ? r.modified : r.baseline) : null)
  let jd = $derived(r && p ? r.input.startJd + p.closest.t / DAY : 0)
  const outcome = {
    clear: 'No impact in simulated interval',
    impact: 'Projected impact',
    indeterminate: 'Indeterminate · resolution limit',
  }
</script>

<section class="panel result-panel">
  <div class="panel-head">
    <h2><Activity size={16} />Propagation results</h2>
    <span class="micro">{ui.comparison ? 'BASELINE + MODIFIED' : 'BASELINE'}</span>
  </div>
  {#if r && p}<div class="result-body">
      <div class="result-data">
        <span class="eyebrow">Closest approach · {r.input.target}</span>
        <div class="ca-value">{km(p.closest.distance)}</div>
        <button
          class="seek-ca"
          title="Seek closest approach"
          onclick={() => {
            ui.playing = false
            seek(jd)
          }}><LocateFixed size={12} />{dateLabel(jd)} · {clockLabel(jd)} TDB</button
        >
        <div class="outcome" class:impact={p.outcome === 'impact'}>
          <i></i>{outcome[p.outcome]}{p.impact ? ' · ' + p.impact : ''}
        </div>
      </div>
      <DistanceChart {r} />
    </div>
  {:else}<p class="empty">
      {prediction.running ? 'Propagating in a worker…' : 'Run a scenario to calculate a trajectory.'}
    </p>{/if}
</section>
