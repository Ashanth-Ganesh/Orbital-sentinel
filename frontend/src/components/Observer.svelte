<script lang="ts">
  import { Telescope } from '@lucide/svelte'
  import type { Body, Snapshot } from '../types'
  import { ui } from '../state/console.svelte'
  import { observerAt, visibility } from '../engine/visibility'
  import { dateLabel, clockLabel, num } from '../services/format'
  let { s, b }: { s: Snapshot; b: Body } = $props()
  let site = $state('Cincinnati'),
    alt = $state(15)
  let result = $derived(observerAt(s.observer, b.id, site, ui.jd))
</script>

<details class="observer">
  <summary><Telescope size={13} />Observer visibility</summary>
  <div class="two-fields">
    <label class="field"
      >Observer site<select bind:value={site}
        >{#each Object.keys(s.observer?.sites ?? { Cincinnati: 1, Greenwich: 1 }) as label}<option
            >{label}</option
          >{/each}</select
      ></label
    >
    <label class="field"
      >Minimum altitude<select bind:value={alt}
        >{#each [10, 15, 20, 30] as deg}<option value={deg}>{deg}°</option>{/each}</select
      ></label
    >
  </div>
  <strong>{visibility(result?.row, alt)}</strong>
  {#if result}<p class="note">
      {dateLabel(result.jd)} · {clockLabel(result.jd)} TDB<br />Altitude {num(result.row[0], 1)}° · Sun {num(
        result.row[1],
        1,
      )}°<br />Elongation {num(result.row[2], 1)}° · V {num(result.row[3], 2)} (estimated)
    </p>
  {:else}<p class="note">No site and brightness sample for this object and epoch.</p>{/if}
  <p class="note">Hourly archive. Weather, extinction and local light pollution are unmodeled.</p>
</details>
