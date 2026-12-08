<script lang="ts">
  import {
    Scan,
    Focus,
    ChevronRight,
    RadioTower,
    ArrowUpRight,
    Orbit,
    Crosshair,
    ExternalLink,
  } from '@lucide/svelte'
  import type { Snapshot } from '../types'
  import { ui, camera, navigate, selectedBody, selectEvent } from '../state/console.svelte'
  import { sample, relative } from '../engine/ephemeris'
  import { length } from '../engine/vector'
  import { AU } from '../engine/units'
  import { involvesBody } from '../services/encounters'
  import { dateLabel, disc, encounterName, num, smallBody, km } from '../services/format'
  import Observer from './Observer.svelte'
  let { s }: { s: Snapshot } = $props()
  let b = $derived(selectedBody(s)),
    st = $derived(sample(b, s, ui.jd)),
    es = $derived(
      relative(
        st,
        sample(
          s.bodies.find((o) => o.id === 'earth')!,
          s,
          ui.jd,
        ),
      ),
    ),
    ss = $derived(
      relative(
        st,
        sample(
          s.bodies.find((o) => o.id === 'sun')!,
          s,
          ui.jd,
        ),
      ),
    )
  let next = $derived(
    s.encounters.filter((e) => e.jd >= ui.jd && involvesBody(b, e)).sort((a, b) => a.jd - b.jd)[0],
  )
  let more = $state(false)
</script>

<section class="panel inspector">
  <div class="panel-head">
    <h2><Scan size={17} />Object inspector</h2>
    <span class="micro">ID {b.designation}</span>
  </div>
  <div class="inspector-scroll">
    <div class="object-hero">
      <div class="hero-graphic">
        <div class="planet-trace"></div>
        <img class:stone={smallBody(b.id)} src={disc(b.id)} alt="" />
      </div>
      <div class="hero-text">
        <span class="eyebrow">{b.kind}</span>
        <h3>{b.name}</h3>
        <p>{b.classification}</p>
      </div>
    </div>
    <div class="inspector-pad">
      <div class="section-title"><span>Physical properties</span></div>
      <dl class="properties">
        <div>
          <dt>Mean diameter</dt>
          <dd>{km(b.radiusKm == null ? null : b.radiusKm * 2)}</dd>
        </div>
        <div>
          <dt>Mass</dt>
          <dd>
            {#if b.massKg}{(b.massKg / 10 ** Math.floor(Math.log10(b.massKg))).toFixed(3)} × 10<sup
                >{Math.floor(Math.log10(b.massKg))}</sup
              > kg{:else}Unknown{/if}
          </dd>
        </div>
        <div>
          <dt>Orbital period</dt>
          <dd>{b.periodDays ? num(b.periodDays, 2) + ' d' : 'Unknown'}</dd>
        </div>
      </dl>
      <div class="section-title"><span>Orbital state</span><Orbit size={13} /></div>
      <dl class="properties">
        <div>
          <dt>Sun distance</dt>
          <dd>{num(length(ss.p) / AU, 4)} AU</dd>
        </div>
        <div>
          <dt>Earth distance</dt>
          <dd>{num(length(es.p) / AU, 4)} AU</dd>
        </div>
        <div>
          <dt>Earth-relative speed</dt>
          <dd>{num(length(es.v), 3)} km/s</dd>
        </div>
      </dl>
      <button class="source-toggle" aria-expanded={more} onclick={() => (more = !more)}
        ><ChevronRight size={13} class={more ? 'turned' : ''} />Source &amp; details</button
      >
      {#if more}<div class="source-details">
          {b.ephemeris} · {dateLabel(ui.jd)} TDB<br />{b.composition ?? 'Composition unknown'}<br />State
          uncertainty unavailable.<br /><a
            href={s.status === 'cached'
              ? 'https://ssd.jpl.nasa.gov/horizons/'
              : b.id === 'apophis'
                ? 'https://ssd.jpl.nasa.gov/ftp/eph/small_bodies/apophis/'
                : smallBody(b.id)
                  ? 'https://ssd.jpl.nasa.gov/sb/elem_tables.html'
                  : 'https://ssd.jpl.nasa.gov/planets/phys_par.html'}
            target="_blank"
            rel="noreferrer">Source tables <ExternalLink size={11} /></a
          >
        </div>{/if}
      <div class="focus-buttons">
        <button class="primary-outline" onclick={() => camera('focus')}
          ><Focus size={15} /> Focus camera</button
        ><button
          class:active={ui.follow}
          title="Follow selected object"
          aria-label="Follow selected object"
          aria-pressed={ui.follow}
          onclick={() => {
            ui.follow = !ui.follow
            if (ui.follow) camera('focus')
          }}><Crosshair size={15} /></button
        >
      </div>
    </div>
    <div class="encounter-mini">
      <div class="section-title">
        <span><RadioTower size={14} /> Next encounter</span><button
          class="plain"
          title="Open alerts"
          aria-label="Open alerts"
          onclick={() => navigate('alerts')}><ArrowUpRight size={15} /></button
        >
      </div>
      {#if next}<button
          class="next-event"
          onclick={() => {
            ui.alertKind = 'approaches'
            navigate('alerts')
            selectEvent(next)
          }}
          ><i></i><span
            ><strong>{encounterName(next.name)}</strong><small
              >{dateLabel(next.jd)} · {km(next.distanceKm)}</small
            ></span
          ><ChevronRight size={14} /></button
        >{:else}<small>No upcoming entry in this snapshot.</small>{/if}
    </div>
    <Observer {s} {b} />
  </div>
</section>
