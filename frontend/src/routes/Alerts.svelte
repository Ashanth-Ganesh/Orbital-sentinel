<script lang="ts">
  import {
    RadioTower,
    SlidersHorizontal,
    Search,
    Waypoints,
    ExternalLink,
    CalendarDays,
    ShieldAlert,
    Orbit,
  } from '@lucide/svelte'
  import type { Encounter, Snapshot } from '../types'
  import { ui, selectEvent, camera, navigate } from '../state/console.svelte'
  import { choose, prediction, run } from '../state/prediction.svelte'
  import { sample } from '../engine/ephemeris'
  import { copyBody } from '../engine/scenarios'
  import { encounterBody } from '../services/encounters'
  import { add } from '../engine/vector'
  import { asJD, LD } from '../engine/units'
  import { clockLabel, dateLabel, encounterName, km, num, probability } from '../services/format'
  let { s }: { s: Snapshot } = $props(),
    query = $state(''),
    target = $state('all'),
    filters = $state(false),
    lo = $state(''),
    hi = $state(''),
    riskId = $state('')
  const min = $derived(lo ? asJD(lo + 'T00:00:00') : -Infinity),
    max = $derived(hi ? asJD(hi + 'T23:59:59') : Infinity)
  let events = $derived(
    s.encounters
      .filter(
        (e) =>
          (target === 'all' || e.target === target) &&
          e.jd >= min &&
          e.jd <= max &&
          (e.name + ' ' + e.designation).toLowerCase().includes(query.toLowerCase()),
      )
      .sort((a, b) => a.jd - b.jd),
  )
  let risks = $derived(
    s.risks.filter(
      (r) =>
        r.designation.toLowerCase().includes(query.toLowerCase()) &&
        target !== 'moon' &&
        (!lo || +r.years.split('-').at(-1)! >= +lo.slice(0, 4)) &&
        (!hi || +r.years.split('-')[0] <= +hi.slice(0, 4)),
    ),
  )
  let selected = $derived(events.find((e) => e.id === ui.eventId)),
    risk = $derived(risks.find((r) => r.designation === riskId) ?? risks[0])
  let tracked = $derived(encounterBody(s, selected))
  let sandboxStart = $derived(
    selected ? (tracked ? Math.max(s.startJd, selected.jd - 1) : selected.jd) : s.startJd,
  )
  $effect(() => {
    if (ui.alertKind === 'approaches' && !events.some((e) => e.id === ui.eventId)) {
      if (events[0]) selectEvent(events[0])
      else if (ui.eventId) {
        ui.eventId = ''
        camera('reset')
      }
    }
  })
  function tab(k: 'approaches' | 'risks') {
    ui.alertKind = k
    ui.playing = false
    camera('reset')
    if (k === 'approaches' && selected) selectEvent(selected)
  }
  function simulate(e: Encounter) {
    const jd = sandboxStart,
      target = e.target === 'moon' ? 'moon' : 'earth'
    choose(s, 'CUSTOM', jd)
    const d = prediction.draft!,
      base = sample(
        s.bodies.find((b) => b.id === target)!,
        s,
        jd,
      )
    d.target = target
    d.startJd = jd
    if (tracked) {
      copyBody(d, tracked, s)
    } else {
      d.name = 'Flyby analogue · ' + encounterName(e.name)
      d.mass = null
      d.composition = 'Unknown'
      d.p = add(base.p, [0, e.distanceKm, 0])
      d.v = add(base.v, [e.speed ?? 0, 0, 0])
      d.radius = (e.diameterKm ?? 0) / 2
    }
    navigate('prediction')
    run(s)
  }
</script>

<section class="panel alerts-panel">
  <div class="panel-head">
    <h2><RadioTower size={17} />Alert records</h2>
    <span class="micro">{s.status === 'archive' ? 'PUBLISHED ARCHIVE' : 'LOCAL CACHE'}</span>
  </div>
  <div class="side-scroll">
    <div class="alert-summary">
      <div><span class="eyebrow">Approaches</span><strong>{events.length}</strong></div>
      <div><span class="eyebrow">Sentry entries</span><strong>{risks.length}</strong></div>
      <div>
        <span class="eyebrow">Nearest flyby</span><strong
          >{events.length ? num(Math.min(...events.map((e) => e.distanceKm)) / LD, 2) : '—'}
          <small>LD</small></strong
        >
      </div>
    </div>
    <div class="alert-content">
      <div class="tabline">
        <button class:chosen={ui.alertKind === 'approaches'} onclick={() => tab('approaches')}
          ><Orbit size={14} />Close approaches</button
        ><button class:chosen={ui.alertKind === 'risks'} onclick={() => tab('risks')}
          ><ShieldAlert size={14} />Sentry archive</button
        >
      </div>
      <div class="filter-bar">
        <div class="searchbox">
          <Search size={14} /><input
            placeholder="Find a designation…"
            aria-label="Filter designation"
            bind:value={query}
          />
        </div>
        <button class:active={filters} aria-expanded={filters} onclick={() => (filters = !filters)}
          ><SlidersHorizontal size={14} />Filters</button
        >
      </div>
      {#if filters}<div class="filter-grid">
          <label
            >Target<select bind:value={target}
              ><option value="all">All targets</option><option value="earth">Earth</option><option
                value="moon">Moon</option
              ></select
            ></label
          ><label>From (TDB)<input type="date" bind:value={lo} /></label><label
            >Through (TDB)<input type="date" bind:value={hi} /></label
          ><button
            onclick={() => {
              lo = ''
              hi = ''
              query = ''
              target = 'all'
            }}>Reset</button
          >
        </div>{/if}
      {#if ui.alertKind === 'approaches'}
        <div class="table-wrap">
          <table>
            <thead><tr><th>Object</th><th>Encounter · TDB</th><th>Distance</th></tr></thead><tbody
              >{#each events as e}<tr class:chosen={e.id === ui.eventId}
                  ><td
                    ><button
                      class="table-select"
                      aria-pressed={e.id === ui.eventId}
                      onclick={() => selectEvent(e)}>{encounterName(e.name)}</button
                    ></td
                  ><td>{dateLabel(e.jd)}</td><td>{num(e.distanceKm / LD, 3)} LD</td></tr
                >{/each}</tbody
            >
          </table>
        </div>
        {#if !events.length}<p class="empty">No close approaches match these filters.</p>{/if}
        {#if selected}<div class="event-detail">
            <span class="eyebrow amber">Close approach · {selected.target}</span>
            <h3>{encounterName(selected.name)}</h3>
            <p><CalendarDays size={13} />{dateLabel(selected.jd)} · {clockLabel(selected.jd)} TDB</p>
            <div class="detail-numbers">
              <div><small>Center distance</small><b>{km(selected.distanceKm)}</b></div>
              <div>
                <small>Relative speed</small><b
                  >{selected.speed === null ? 'Unknown' : num(selected.speed, 3) + ' km/s'}</b
                >
              </div>
            </div>
            <dl class="properties">
              <div>
                <dt>Distance range (3σ)</dt>
                <dd>{num(selected.minKm)} – {km(selected.maxKm)}</dd>
              </div>
              <div>
                <dt>Time uncertainty (3σ)</dt>
                <dd>{selected.timeUncertainty ?? 'Unknown'} h:m</dd>
              </div>
              <div>
                <dt>JPL orbit solution</dt>
                <dd>{selected.orbitId ?? 'Unknown'}</dd>
              </div>
            </dl>
            <div class="detail-action">
              <button
                class="primary-outline"
                disabled={(!tracked && selected.speed === null) || sandboxStart + 7 > s.endJd}
                onclick={() => simulate(selected!)}><Waypoints size={14} />Open in Prediction</button
              ><a href="https://ssd-api.jpl.nasa.gov/doc/cad.html" target="_blank" rel="noreferrer"
                >JPL CAD <ExternalLink size={11} /></a
              >
            </div>
            <p class="note">
              {tracked
                ? 'The path uses ' +
                  tracked.ephemeris +
                  '. The table preserves the separate CAD solution.'
                : 'Only scalar encounter data are available. A sandbox analogue uses an assumed direction.'}
            </p>
          </div>{/if}
      {:else}<div class="table-wrap">
          <table>
            <thead><tr><th>Designation</th><th>Impact years</th><th>Cumulative IP</th></tr></thead><tbody
              >{#each risks as r}<tr class:chosen={risk?.designation === r.designation}
                  ><td
                    ><button class="table-select" onclick={() => (riskId = r.designation)}
                      >{r.designation}</button
                    ></td
                  ><td>{r.years}</td><td>{probability(r.probability)}</td></tr
                >{/each}</tbody
            >
          </table>
        </div>
        {#if risk}<div class="event-detail">
            <span class="eyebrow amber">Earth · Official source summary</span>
            <h3>{risk.designation}</h3>
            <p>{s.riskStatus} · impact years {risk.years}</p>
            <div class="detail-numbers">
              <div><small>Cumulative probability</small><b>{probability(risk.probability)}</b></div>
              <div><small>Virtual impactors</small><b>{risk.solutions}</b></div>
            </div>
            <dl class="properties">
              <div>
                <dt>Maximum Torino scale</dt>
                <dd>{num(risk.torino)}</dd>
              </div>
              <div>
                <dt>Last observation</dt>
                <dd>{risk.lastObservation ?? 'Unknown'}</dd>
              </div>
            </dl>
            <p class="note">
              Probability spans all listed virtual impactors. This summary supplies no single encounter
              epoch or nominal distance.
            </p>
            <a
              class="source-link"
              href="https://ssd-api.jpl.nasa.gov/doc/sentry.html"
              target="_blank"
              rel="noreferrer">JPL Sentry source <ExternalLink size={12} /></a
            >
          </div>{:else}<p class="empty">
            No matching entries in this snapshot. Current risk is unknown.
          </p>{/if}{/if}
    </div>
  </div>
</section>
