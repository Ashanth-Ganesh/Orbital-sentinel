<script lang="ts">
  import { Search, ListTree, ArrowDownUp, SlidersHorizontal } from '@lucide/svelte'
  import { tick } from 'svelte'
  import type { Body, Snapshot } from '../types'
  import { involvesBody } from '../services/encounters'
  import { ui, selectBody } from '../state/console.svelte'
  import { disc, smallBody } from '../services/format'
  let { s }: { s: Snapshot } = $props(),
    query = $state(''),
    kind = $state('All'),
    sort = $state('System order'),
    sortOpen = $state(false),
    field: HTMLInputElement
  const kinds = ['All', 'Planets', 'Small bodies', 'Moons', 'Stars']
  let list = $derived.by(() => {
    const a = s.bodies.filter(
      (b) =>
        (kind === 'All' ||
          (kind === 'Planets' && b.kind === 'Planet') ||
          (kind === 'Small bodies' && smallBody(b.id)) ||
          (kind === 'Moons' && b.kind === 'Moon') ||
          (kind === 'Stars' && b.kind === 'Star')) &&
        (b.name + ' ' + b.designation + ' ' + b.classification)
          .toLowerCase()
          .includes(query.toLowerCase()),
    )
    const next = (b: Body) => {
      return Math.min(
        ...s.encounters.filter((e) => involvesBody(b, e) && e.jd >= ui.jd).map((e) => e.jd),
        Infinity,
      )
    }
    if (sort === 'Name') a.sort((a, b) => a.name.localeCompare(b.name))
    if (sort === 'Next encounter') a.sort((a, b) => next(a) - next(b) || a.name.localeCompare(b.name))
    return a
  })
  async function shortcut(e: KeyboardEvent) {
    if (
      e.key === '/' &&
      !e.defaultPrevented &&
      !e.ctrlKey &&
      !e.altKey &&
      !e.metaKey &&
      !ui.settings &&
      !(e.target instanceof HTMLInputElement) &&
      !(e.target instanceof HTMLTextAreaElement) &&
      !(e.target instanceof HTMLSelectElement) &&
      !(e.target instanceof HTMLElement && e.target.isContentEditable)
    ) {
      e.preventDefault()
      if (!field.getClientRects().length) {
        ui.mobilePanel = 'catalog'
        await tick()
      }
      field.focus()
    }
  }
</script>

<svelte:window onkeydown={shortcut} />
<section class="panel catalog">
  <div class="panel-head">
    <h2><ListTree size={17} />Object catalog</h2>
    <span class="count">{s.bodies.length}</span>
  </div>
  <div class="catalog-controls">
    <div class="searchbox">
      <Search size={15} /><input
        aria-label="Search objects"
        bind:this={field}
        bind:value={query}
        placeholder="Search objects…"
      /><kbd>/</kbd>
    </div>
    <div class="cat-options">
      <label
        ><SlidersHorizontal size={13} /><select aria-label="Object type" bind:value={kind}
          >{#each kinds as k}<option value={k}>{k === 'All' ? 'All types' : k}</option>{/each}</select
        ></label
      >
      <button
        title="Sort objects"
        aria-label="Sort objects"
        aria-expanded={sortOpen}
        onclick={() => (sortOpen = !sortOpen)}><ArrowDownUp size={14} /></button
      >
    </div>
    {#if sortOpen}<label class="sort"
        >Sort by<select bind:value={sort}
          ><option>System order</option><option>Name</option><option>Next encounter</option></select
        ></label
      >{/if}
  </div>
  <div class="catalog-list">
    {#each list as b (b.id)}
      <button
        class="body-row"
        class:selected={ui.selected === b.id}
        aria-pressed={ui.selected === b.id}
        onclick={() => selectBody(b.id)}
      >
        <span class="mini-planet" class:ringed={b.id === 'saturn'} class:stone={smallBody(b.id)}
          ><img src={disc(b.id)} alt="" /></span
        >
        <span class="body-text"><strong>{b.name}</strong><small>{b.classification}</small></span
        >{#if ui.selected === b.id}<span class="selection-dot"></span>{/if}</button
      >
    {:else}<p class="empty">No matching objects.</p>{/each}
  </div>
  <div class="catalog-foot">
    <span class="tiny-dot"></span>{list.length} of {s.bodies.length} cataloged bodies
  </div>
</section>
