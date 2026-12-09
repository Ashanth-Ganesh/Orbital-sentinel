<script lang="ts">
  import { onMount } from 'svelte'
  import {
    Telescope,
    RadioTower,
    Waypoints,
    Settings2,
    Database,
    ChevronRight,
    Radio,
    X,
    FlaskConical,
    RefreshCw,
  } from '@lucide/svelte'
  import Catalog from './components/Catalog.svelte'
  import Inspector from './components/Inspector.svelte'
  import Timeline from './components/Timeline.svelte'
  import Alerts from './routes/Alerts.svelte'
  import Prediction from './routes/Prediction.svelte'
  import PredictionResults from './components/PredictionResults.svelte'
  import { cancel, prediction } from './state/prediction.svelte'
  import { loadSnapshot } from './services/snapshot'
  import {
    ui,
    resources,
    setSnapshot,
    enter,
    restore,
    persist,
    tick,
    camera,
  } from './state/console.svelte'
  import type { Route } from './types'
  const viewportModule = import('./scene/Viewport.svelte')
  let s = $derived(resources.snapshot),
    error = $state(''),
    sourceMessage = $state(''),
    busy = $state(false),
    source = $state('Bundled archive')
  const nav = [
    { id: 'explore', name: 'Explore', icon: Telescope },
    { id: 'alerts', name: 'Alerts', icon: RadioTower },
    { id: 'prediction', name: 'Prediction', icon: Waypoints },
  ] as const
  const titles = {
    explore: 'Solar system explorer',
    alerts: 'Encounter monitor',
    prediction: 'Trajectory prediction',
  }
  const subtitles = {
    explore: 'Explore celestial bodies, orbits, and encounters across the solar system.',
    alerts: 'Inspect close approaches and published Earth impact-risk records.',
    prediction: 'Compare a hypothetical trajectory with a timed velocity change.',
  }
  function route() {
    const hash = location.hash.slice(1)
    enter(nav.some((n) => n.id === hash) ? (hash as Route) : 'explore')
  }
  async function load(useApi = false) {
    busy = true
    sourceMessage = ''
    try {
      const snap = await loadSnapshot(useApi ? 'api' : 'bundle')
      cancel(false)
      prediction.draft = null
      prediction.signature = ''
      setSnapshot(snap)
      source = snap.stale ? 'Stale local cache' : useApi ? 'Local API cache' : 'Bundled archive'
      error = ''
      route()
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Load failed'
      if (s) sourceMessage = msg + '. Previous snapshot retained.'
      else error = msg
    } finally {
      busy = false
    }
  }
  onMount(() => {
    restore()
    void load()
    window.addEventListener('hashchange', route)
    let t = performance.now()
    const timer = setInterval(() => {
      const now = performance.now()
      tick((now - t) / 1000)
      t = now
    }, 80)
    return () => {
      clearInterval(timer)
      window.removeEventListener('hashchange', route)
    }
  })
  $effect(() => {
    persist()
  })
  let dialog: HTMLDialogElement
  function dismissSettings(event: KeyboardEvent) {
    if (ui.settings && event.key === 'Escape' && !event.defaultPrevented) {
      event.preventDefault()
      ui.settings = false
    }
  }
  $effect(() => {
    if (ui.settings) dialog?.showModal()
    else dialog?.close()
  })
</script>

<svelte:window onkeydowncapture={dismissSettings} />

<header class="topbar">
  <a href="#explore" class="brand" aria-label="Orbital Sentinel home"
    ><img src={import.meta.env.BASE_URL + 'mark.svg'} alt="" /><span>Orbital <b>Sentinel</b></span></a
  >
  <nav>
    {#each nav as n}<a
        href={'#' + n.id}
        class:current={ui.route === n.id}
        aria-current={ui.route === n.id ? 'page' : undefined}><n.icon size={16} />{n.name}</a
      >{/each}
  </nav>
  <div class="header-right">
    <span class="source-indicator"><i></i>{source}</span><span class="head-separator"></span><button
      class="settings-button"
      title="Settings and sources"
      aria-label="Settings and sources"
      onclick={() => (ui.settings = true)}><Settings2 size={18} /></button
    >
  </div>
</header>
<main class:sandbox={ui.route === 'prediction'}>
  <div class="page-heading">
    <div>
      <div class="breadcrumb">
        <span></span> MISSION CONTROL <ChevronRight size={10} />
        {ui.route === 'prediction' ? 'SANDBOX' : 'OBSERVATORY'}
      </div>
      <h1>{titles[ui.route]}</h1>
      <p>{subtitles[ui.route]}</p>
    </div>
    <button class="mode-badge" title="Data mode and sources" onclick={() => (ui.settings = true)}
      >{#if ui.route === 'prediction'}<FlaskConical size={15} />Sandbox mode{:else}<Radio
          size={15}
        />Observatory mode{/if}</button
    >
  </div>
  {#if s}<div class="mobile-tabs" aria-label="Workspace panels">
      {#each ui.route === 'explore' ? ['catalog', 'view', 'inspector'] : ['view', 'details'] as tab}<button
          class:active={ui.mobilePanel === tab}
          onclick={() => (ui.mobilePanel = tab)}>{tab}</button
        >{/each}
    </div>
    <div class={'workspace ' + ui.route + ' mobile-' + ui.mobilePanel}>
      {#if ui.route === 'explore'}<div class="left-slot"><Catalog {s} /></div>{/if}
      <div class="scene-slot">
        {#await viewportModule}<div class="panel loading">
            Loading orbital view…
          </div>{:then module}{#key s}<module.default />{/key}{:catch}<div class="panel loading">
            3D module unavailable. Catalog and numerical tools are available.
          </div>{/await}{#if ui.route === 'prediction'}<PredictionResults />{/if}
      </div>
      <div class="right-slot">
        {#if ui.route === 'explore'}<Inspector {s} />{:else if ui.route === 'alerts'}<Alerts
            {s}
          />{:else}{#key s}<Prediction {s} />{/key}{/if}
      </div>
    </div>
    <Timeline {s} />
  {:else}<div class="loading panel" role="status">
      {error || 'Loading the local ephemeris…'}{#if error}<button onclick={() => load()}
          >Retry snapshot</button
        >{/if}
    </div>{/if}
</main>
<footer class="statusbar">
  <span title={ui.device}
    ><span class="tiny-dot"></span>
    {ui.backend}{#if ui.diagnostics}
      · {ui.fps} FPS{/if}</span
  ><span><Database size={12} /> {s?.label ?? 'Loading archive'}</span><span class="footer-right"
    >Ecliptic J2000 <i></i> TDB <i></i> km / km·s⁻¹</span
  >
</footer>
<dialog bind:this={dialog} onclose={() => (ui.settings = false)}>
  <div class="panel-head">
    <h2><Settings2 size={17} />Settings &amp; sources</h2>
    <button class="icon" aria-label="Close settings" onclick={() => (ui.settings = false)}
      ><X size={16} /></button
    >
  </div>
  <div class="dialog-body">
    <h3>Display</h3>
    <label
      >Graphics quality<select bind:value={ui.quality}
        ><option>Low</option><option>Medium</option><option>High</option></select
      ></label
    >
    <label
      >Overview scale<select bind:value={ui.scale} onchange={() => camera('reset')}
        ><option>Illustrative</option><option>Physical</option></select
      ></label
    >
    <label>Show frame rate<input type="checkbox" bind:checked={ui.diagnostics} /></label>
    <h3>Data sources</h3>
    <p>
      {source} · {s?.label ?? 'Loading'}. {s?.fetchedAt
        ? 'Retrieved ' + s.fetchedAt
        : 'Assembled ' + (s?.assembledAt ?? '—') + '. Published examples have no live retrieval time.'}
    </p>
    <div class="dialog-actions">
      <button disabled={busy} onclick={() => load(false)}>Load bundled archive</button>
      {#if import.meta.env.MODE !== 'pages'}
        <button disabled={busy} onclick={() => load(true)}
          ><RefreshCw size={13} />Read local API cache</button
        >
      {/if}
    </div>
    {#if sourceMessage}<p role="status" class="warning">{sourceMessage}</p>{/if}
    <p class="disclaimer">
      Orbital Sentinel is a classroom visualization and simulation tool, not an operational
      planetary-defense warning system. Official risk information comes from the cited source and may be
      stale.
    </p>
    <a
      class="source-link"
      href={import.meta.env.BASE_URL + 'third-party-notices.txt'}
      target="_blank"
      rel="noreferrer"
    >
      Planet imagery and software credits
    </a>
  </div>
</dialog>
