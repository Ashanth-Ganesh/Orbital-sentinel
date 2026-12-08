<script lang="ts">
  import { Canvas } from '@threlte/core/webgpu'
  import { WebGPURenderer } from 'three/webgpu'
  import { Box, Layers3, Maximize, Focus, Plus, Minus, RotateCcw, Orbit, Move } from '@lucide/svelte'
  import RenderScene from './RenderScene.svelte'
  import { camera, ui, resources, type Layers } from '../state/console.svelte'
  import { getBodyPreview, getViewTarget } from '../state/prediction.svelte'
  import { encounterBody } from '../services/encounters'
  let overlay = $state<HTMLDivElement>(),
    host: HTMLElement,
    open = $state(false),
    failed = $state(false),
    full = $state(false)
  const layerNames: Record<keyof Layers, string> = {
    planets: 'Planets',
    moons: 'Moons',
    asteroids: 'Tracked small bodies',
    belt: 'Illustrative asteroid belt',
    labels: 'Object labels',
    orbits: 'Orbital paths / guides',
    predictions: 'Prediction paths',
  }
  let visibleLayers = $derived(
    Object.entries(layerNames).filter(([k]) => {
      if (k === 'predictions') return ui.route === 'prediction'
      if (k === 'asteroids' && ui.route === 'alerts') return !!encounterTrack
      if (['asteroids', 'belt'].includes(k))
        return ui.route === 'explore' || (ui.route === 'prediction' && ui.frame === 'Heliocentric')
      if (k === 'orbits' && ui.route === 'prediction') return ui.frame === 'Heliocentric'
      return true
    }),
  )
  function createRenderer(canvas: HTMLCanvasElement) {
    const renderer = new WebGPURenderer({
      canvas,
      antialias: true,
      alpha: true,
      forceWebGL: new URLSearchParams(location.search).get('renderer') === 'webgl',
    })
    const initialize = renderer.init.bind(renderer)
    // Threlte mounts its scheduler after init resolves. Keep it unmounted if both backends fail.
    const ready = initialize()
      .then(() => {
        ui.backend = 'isWebGPUBackend' in renderer.backend ? 'WebGPU' : 'WebGL 2'
        const device = (
          renderer.backend as {
            device?: { adapterInfo?: { description: string; vendor: string; architecture: string } }
          }
        ).device?.adapterInfo
        ui.device =
          device?.description ||
          [device?.vendor, device?.architecture].filter(Boolean).join(' ') ||
          'Device details unavailable'
        return renderer
      })
      .catch(() => {
        ui.backend = 'Unavailable'
        failed = true
        return new Promise<WebGPURenderer>(() => {})
      })
    renderer.init = () => ready
    return renderer
  }
  async function fullscreen() {
    try {
      if (document.fullscreenElement) await document.exitFullscreen()
      else await host.requestFullscreen()
    } catch {
      full = !full
    }
  }
  let preview = $derived(getBodyPreview())
  let predictionTarget = $derived(getViewTarget())
  let currentFrame = $derived(
    ui.route === 'alerts'
      ? 'Encounter geometry'
      : ui.route === 'prediction'
        ? ui.frame === 'Target-relative'
          ? predictionTarget === 'moon'
            ? 'Moon-relative frame'
            : 'Earth-relative frame'
          : 'Heliocentric frame'
        : 'Heliocentric frame',
  )
  let encounterTrack = $derived(
    resources.snapshot &&
      encounterBody(
        resources.snapshot,
        resources.snapshot.encounters.find((e) => e.id === ui.eventId),
      ),
  )
  function changeScale(value: string) {
    if (ui.route === 'alerts') ui.encounterScale = value
    else ui.scale = value
    camera('reset')
  }
  let help = $derived(
    ui.route === 'alerts'
      ? ui.alertKind === 'risks'
        ? 'No encounter geometry in source summary'
        : ui.encounterScale === 'Illustrative'
          ? 'Distance guide · radii exaggerated'
          : 'Linear distances · physical radii'
      : ui.route === 'prediction' && (ui.frame === 'Target-relative' || ui.scale === 'Physical')
        ? 'Linear distances · test body marker enlarged as needed'
        : ui.scale === 'Physical'
          ? 'Linear distances · physical radii'
          : 'Distances compressed · sizes exaggerated',
  )
</script>

<section class="panel viewport" class:expanded={full} bind:this={host} aria-label="Orbital viewport">
  <div class="panel-head">
    <h2>
      <Box size={17} />
      {ui.route === 'explore'
        ? 'Orbital view'
        : ui.route === 'alerts'
          ? 'Encounter view'
          : 'Trajectory view'}
    </h2>
    <div class="tools">
      <button class:active={open} aria-expanded={open} onclick={() => (open = !open)}
        ><Layers3 size={14} /> Layers</button
      ><button class="icon" title="Toggle fullscreen" aria-label="Toggle fullscreen" onclick={fullscreen}
        ><Maximize size={15} /></button
      >
    </div>
  </div>
  <div class="space">
    <div class="sky"></div>
    <div class="render">
      {#if overlay && resources.snapshot && !failed}
        <svelte:boundary>
          <Canvas
            {createRenderer}
            dpr={Math.min(devicePixelRatio, ui.quality === 'Low' ? 1 : ui.quality === 'High' ? 2 : 1.5)}
            ><RenderScene {overlay} /></Canvas
          >
          {#snippet failed(error)}<div class="graphics-message">
              Graphics unavailable · {error instanceof Error ? error.message : 'Initialization failed'}
            </div>{/snippet}
        </svelte:boundary>
      {/if}
      {#if failed}<div class="graphics-message">
          3D graphics unavailable. The catalog, timeline, and numerical results are available.
        </div>{/if}
    </div>
    <div class="map-labels" bind:this={overlay}></div>
    <div class="frame-badge"><span class="frame-dot"></span>{currentFrame}</div>
    {#if open}<div class="layer-pop">
        <div class="eyebrow">Visible layers</div>
        {#each visibleLayers as [k, label]}<label
            ><input type="checkbox" bind:checked={ui.layers[k as keyof Layers]} />{label}</label
          >{/each}{#if ui.route !== 'prediction' || ui.frame === 'Heliocentric'}<label
            class="scale-option"
            >Render scale<select
              value={ui.route === 'alerts' ? ui.encounterScale : ui.scale}
              onchange={(e) => changeScale(e.currentTarget.value)}
              ><option>Illustrative</option><option>Physical</option></select
            ></label
          >{/if}
      </div>{/if}
    <div class="map-bottom">
      <div class="legend">
        {#if ui.route === 'prediction'}
          {#if preview}Initial position{/if}
          {#if resources.result && ui.layers.predictions}
            {#if preview}
              · Last run{/if}<span class="key-line cyan"></span>Baseline
            {#if ui.comparison}<span class="key-line violet dashed"></span>Modified{/if}
          {:else if !preview}Test body{/if}
        {:else if ui.route === 'alerts'}{#if ui.alertKind === 'approaches' && ui.eventId}{#if encounterTrack && ui.layers.asteroids}<span
                class="key-line cyan"
              ></span>{encounterTrack.name} path{/if}{#if ui.layers.orbits}<span
                class="key-line amber dashed"
              ></span>Nominal distance{/if}{:else}Earth reference view{/if}{:else}<span
            class="key-line cyan"
          ></span>Selected orbit <span class="key-line dim"></span>Planetary orbit{/if}
      </div>
      <div class="map-actions">
        <button title="Zoom in" aria-label="Zoom in" onclick={() => camera('in')}
          ><Plus size={16} /></button
        ><button title="Zoom out" aria-label="Zoom out" onclick={() => camera('out')}
          ><Minus size={16} /></button
        >
        {#if ui.route === 'explore'}<button
            title="Focus selected object"
            aria-label="Focus selected object"
            onclick={() => camera('focus')}><Focus size={15} /></button
          >{:else if ui.route === 'prediction'}<button
            title={ui.trackTestBody ? 'Stop following test body' : 'Follow test body'}
            aria-label="Follow test body"
            aria-pressed={ui.trackTestBody}
            class:active={ui.trackTestBody}
            disabled={!preview && !resources.result}
            onclick={() => {
              if (ui.trackTestBody) ui.trackTestBody = false
              else camera('track-test-body')
            }}><Focus size={15} /></button
          >{/if}
        <button title="Reset camera" aria-label="Reset camera" onclick={() => camera('reset')}
          ><RotateCcw size={14} /></button
        >
      </div>
    </div>
  </div>
  <div class="view-foot">
    <span><Orbit size={13} /> {help}</span><span class="mouse-help"
      ><Move size={13} /> Drag to orbit</span
    >
  </div>
</section>
