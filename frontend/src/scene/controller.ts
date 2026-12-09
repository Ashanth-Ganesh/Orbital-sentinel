import * as T from 'three/webgpu'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import type { Body, Path, Vec } from '../types'
import { resources, ui, selectBody, camera } from '../state/console.svelte'
import { orbit, relative, sample } from '../engine/ephemeris'
import { pathState, playbackBodyPosition, type TestBodyPosition } from '../engine/playback'
import { AU, DAY } from '../engine/units'
import { add, length, mul, sub, toThree, unit } from '../engine/vector'
import { display } from './projection'
import { belt, clearGroup, line, makeAssets, radii } from './materials'
import { encounterName } from '../services/format'
import { encounterBody } from '../services/encounters'
import { getBodyPreview, getViewTarget, prediction } from '../state/prediction.svelte'
import { createTestBodyMarker } from './testBodyMarker'

const vec = (v: Vec) => new T.Vector3(...v)
const colors = {
  orbit: 0x42617e,
  selected: 0x44d9df,
  baseline: 0x73dae5,
  modified: 0xb78bff,
  alert: 0xebbc75,
}
export function createScene(
  scene: T.Scene,
  cam: T.PerspectiveCamera,
  canvas: HTMLCanvasElement,
  overlay: HTMLElement,
) {
  const s = resources.snapshot!,
    byId = new Map(s.bodies.map((b) => [b.id, b]))
  const assets = makeAssets(),
    root = new T.Group(),
    tracks = new T.Group(),
    guide = new T.Group(),
    dust = belt()
  const objects = new Map(s.bodies.map((b) => [b.id, assets.body(b)]))
  for (const m of objects.values()) root.add(m.group)
  root.add(dust, tracks, guide)
  scene.add(root)
  const sky = new T.TextureLoader().load(import.meta.env.BASE_URL + 'textures/sky.webp')
  sky.mapping = T.EquirectangularReflectionMapping // wraps the image around the scene
  sky.colorSpace = T.SRGBColorSpace
  scene.background = sky
  scene.backgroundIntensity = 4 // raise or lower to taste
  const labelNodes = new Map<string, HTMLButtonElement>()
  const coords = new Map<string, { x: number; y: number; z: number; size: number }>()
  const controls = new OrbitControls(cam, canvas)
  controls.enableDamping = true
  controls.dampingFactor = 0.13
  controls.minDistance = 0.012
  controls.maxDistance = 4000
  controls.maxPolarAngle = Math.PI * 0.94
  cam.fov = 37
  cam.near = 0.001
  cam.far = 12000
  cam.updateProjectionMatrix()
  let lastKey = '',
    lastAction = -1,
    lastRun = resources.result,
    focus = false,
    focusId = '',
    lastTime = NaN,
    lastLabel = -1,
    lastQuality = ''
  let tween = 0,
    dest = new T.Vector3(),
    aim = new T.Vector3(),
    camStart = new T.Vector3(),
    aimStart = new T.Vector3()
  let simTime = 0,
    frameCount = 0,
    fpsTime = 0,
    mid = new T.Vector3()
  let ghosts: { id: string; title: string; point: T.Vector3; t: number }[] = [],
    impactPin: T.Vector3 | null = null
  let focusAnchor: Vec = [0, 0, 0]
  let lunarGuide: T.Line | null = null
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
  const dotMesh = (color: number) =>
    new T.Mesh(new T.SphereGeometry(1, 12, 8), new T.MeshBasicMaterial({ color }))
  const marker = dotMesh(colors.modified)
  const testBody = createTestBodyMarker(assets)
  let shownBody: TestBodyPosition | null = null
  let lastPreview: TestBodyPosition | null = null
  let previewUnit = 0
  let followedPoint: T.Vector3 | null = null
  root.add(marker, testBody.group)
  function state(id: string, jd = ui.jd) {
    return sample(byId.get(id)!, s, jd)
  }
  function localMode() {
    return (
      ui.route === 'alerts' ||
      (ui.route === 'prediction' && ui.frame === 'Target-relative') ||
      (focus && ui.scale === 'Physical')
    )
  }
  function target() {
    return ui.route === 'prediction'
      ? getViewTarget()
      : ui.route === 'alerts'
        ? (event()?.target ?? 'earth')
        : focusId || ui.selected
  }
  function event() {
    return ui.alertKind === 'approaches' ? s.encounters.find((e) => e.id === ui.eventId) : undefined
  }
  function localUnit() {
    return ui.route === 'prediction'
      ? Math.max(6371, (resources.result?.baseline.closest.distance ?? 0) / 120, previewUnit)
      : 6371
  }
  function project(p: Vec, jd = ui.jd) {
    if (localMode())
      return vec(
        toThree(
          mul(
            sub(p, ui.route === 'explore' && !ui.follow ? focusAnchor : state(target(), jd).p),
            1 / localUnit(),
          ),
        ),
      )
    return vec(display(sub(p, state('sun', jd).p), ui.scale === 'Physical'))
  }
  function projectedBody(b: Body) {
    const p = state(b.id).p
    if (b.id === 'moon' && !localMode() && ui.scale === 'Illustrative') {
      return project(state('earth').p).add(vec(toThree(mul(sub(p, state('earth').p), 5.8 / 384400))))
    }
    return project(p)
  }
  function scaleOf(b: Body) {
    if (ui.route === 'alerts' && b.id === target() && ui.encounterScale === 'Illustrative')
      return Math.max((b.radiusKm ?? 0) / 6371, ((event()?.distanceKm ?? 38000) / 6371) * 0.32)
    if (localMode()) return (b.radiusKm ?? 0) / localUnit()
    if (ui.scale === 'Physical') return ((b.radiusKm ?? 0) * 12) / 149597870.7
    return radii[b.id] ?? 1.02
  }
  function label(
    id: string,
    title: string,
    point: T.Vector3,
    size: number,
    priority: boolean,
    click?: () => void,
  ) {
    const v = point.clone().project(cam),
      w = canvas.clientWidth,
      h = canvas.clientHeight
    const x = ((v.x + 1) * w) / 2,
      y = ((1 - v.y) * h) / 2
    if (v.z < 0 || v.z > 1 || x < 5 || x > w - 10 || y < 14 || y > h - 16) return
    const rad =
      (size * h) /
      (2 * Math.tan((cam.fov * Math.PI) / 360) * Math.max(0.001, cam.position.distanceTo(point)))
    coords.set(id, { x, y, z: v.z, size: rad })
    if (!ui.layers.labels) return
    const dx = x > w * 0.8 ? -Math.max(rad + 6, 12) : Math.max(rad + 6, 10)
    const top = id === 'test-body' ? (y < 34 ? y + 12 : y - 30) : y - (priority ? 9 : 4)
    if (
      !priority &&
      Array.from(labelNodes.values()).some(
        (n) =>
          n.style.display !== 'none' &&
          Math.abs(Number(n.dataset.x) - (x + dx)) < 54 &&
          Math.abs(Number(n.dataset.y) - top) < 16,
      )
    )
      return
    let n = labelNodes.get(id)
    if (!n) {
      n = document.createElement('button')
      n.type = 'button'
      n.className = 'map-label'
      overlay.appendChild(n)
      labelNodes.set(id, n)
    }
    n.onclick = click ?? (() => selectBody(id))
    n.textContent = title
    if (id === 'test-body') n.title = 'Follow ' + title
    n.classList.toggle('selected', priority)
    n.classList.toggle('minor', id === 'closest' || id === 'event' || id === 'test-body')
    n.classList.toggle('test-body-label', id === 'test-body')
    n.style.transform =
      'translate(' +
      Math.round(x + dx) +
      'px,' +
      Math.round(top) +
      'px)' +
      (dx < 0 ? ' translateX(-100%)' : '')
    n.style.display = 'block'
    n.dataset.x = String(x + dx)
    n.dataset.y = String(top)
  }
  function updateBodies() {
    for (const b of s.bodies) {
      const o = objects.get(b.id)!,
        p = projectedBody(b),
        rad = scaleOf(b)
      const local = localMode()
      o.group.visible =
        b.kind === 'Planet'
          ? ui.layers.planets
          : b.kind === 'Moon'
            ? ui.layers.moons
            : b.kind === 'Star' || ui.layers.asteroids
      if (local && b.id !== target() && b.id !== 'moon' && b.id !== 'earth') o.group.visible = false
      o.mesh.visible = rad > 0
      o.group.position.copy(p)
      o.group.scale.setScalar(rad)
      o.detail(
        ui.quality !== 'Low' &&
          ((ui.route === 'explore' && focus && b.id === focusId) ||
            (ui.route !== 'explore' && b.id === target())),
      )
      const solar = unit(sub(state('sun').p, state(b.id).p))
      o.direction.value.copy(vec(toThree(solar)))
      // The scalar CAD diagram has no reconstructed approach azimuth. Use portrait lighting there.
      if (ui.route === 'alerts') o.direction.value.set(-0.66, 0.4, 0.65).normalize()
      o.mesh.rotation.y = 0.8 + (ui.jd - s.epochJd) * 0.55
    }
    if (lunarGuide) lunarGuide.position.copy(project(state('earth').p))
    if (ui.route === 'alerts' && event()) {
      const e = event()!,
        b = encounterBody(s, e)
      marker.visible = !!b && Math.abs(ui.jd - e.jd) < 0.34 && ui.layers.asteroids
      if (b) {
        marker.position.copy(project(state(b.id).p))
        marker.scale.setScalar(Math.max(0.07, (e.distanceKm / 6371) * 0.015))
        marker.material.color.setHex(colors.selected)
      }
    } else marker.visible = false
  }
  function updateTestBody(preview: TestBodyPosition | null) {
    const result = resources.result
    shownBody =
      ui.route === 'prediction'
        ? (preview ?? (result && playbackBodyPosition(result, ui.comparison, ui.jd)))
        : null
    testBody.group.visible = !!shownBody
    if (!shownBody) return
    testBody.group.position.copy(project(shownBody.p, shownBody.jd))
    testBody.direction.value.copy(vec(toThree(unit(sub(state('sun', shownBody.jd).p, shownBody.p)))))
  }
  function startFollowingTestBody() {
    camera('track-test-body')
  }
  function followBody(reframe: boolean) {
    if (!ui.trackTestBody || !shownBody) {
      followedPoint = null
      return
    }
    const point = testBody.group.position
    if (reframe || !followedPoint) {
      const direction = cam.position.clone().sub(controls.target).normalize()
      const distance = localMode() ? Math.min(320, Math.max(6, point.length() * 2.7 + 4)) : 38
      setCamera(point, direction.multiplyScalar(distance), false)
      followedPoint = point.clone()
    } else if (!point.equals(followedPoint)) {
      const delta = point.clone().sub(followedPoint)
      controls.target.add(delta)
      cam.position.add(delta)
      if (tween) {
        aim.add(delta)
        dest.add(delta)
        aimStart.add(delta)
        camStart.add(delta)
      }
      followedPoint.copy(point)
    }
  }
  function drawGuides() {
    clearGroup(tracks)
    lunarGuide = null
    clearGroup(guide)
    ghosts = []
    impactPin = null
    const r = resources.result
    if (!localMode() && ui.layers.orbits) {
      for (const b of s.bodies) {
        if (b.id === 'sun' || b.id === 'moon' || !objects.get(b.id)?.group.visible) continue
        const path = orbit(relative(state(b.id), state('sun')), byId.get('sun')!.gm!)
        tracks.add(
          line(
            path.map((p) => vec(display(p, ui.scale === 'Physical'))),
            b.id === ui.selected ? colors.selected : colors.orbit,
            b.id === ui.selected ? 0.97 : b.kind === 'Planet' ? 0.64 : 0.31,
          ),
        )
      }
    }
    if (!localMode() && ui.scale === 'Illustrative' && ui.layers.orbits && ui.layers.moons) {
      const lunar = orbit(relative(state('moon'), state('earth')), byId.get('earth')!.gm!)
      lunarGuide = line(
        lunar.map((p) => vec(toThree(mul(p, 5.8 / 384400)))),
        0x7894a8,
        0.44,
      )
      lunarGuide.position.copy(project(state('earth').p))
      tracks.add(lunarGuide)
    }
    if (ui.route === 'alerts' && event()) {
      const e = event()!,
        r = e.distanceKm / 6371
      const ring = Array.from(
        { length: 221 },
        (_, i) => new T.Vector3(r * Math.cos((i * Math.PI) / 110), 0, r * Math.sin((i * Math.PI) / 110)),
      )
      if (ui.layers.orbits) guide.add(line(ring, colors.alert, 0.7, true))
      const observed = encounterBody(s, e)
      if (observed) {
        mid = project(sample(observed, s, e.jd).p, e.jd)
      } else mid = new T.Vector3(r * 0.87, 0, r * Math.sqrt(1 - 0.87 ** 2))
      if (observed && ui.layers.asteroids) {
        const from = Math.max(s.startJd, e.jd - 0.34),
          to = Math.min(s.endJd, e.jd + 0.34)
        const points = Array.from({ length: 161 }, (_, i) => {
          const jd = from + ((to - from) * i) / 160
          return project(sample(observed, s, jd).p, jd)
        })
        guide.add(line(points, colors.selected, 0.95))
      }
      if (ui.layers.orbits) guide.add(line([new T.Vector3(), mid], colors.alert, 0.8, true))
      const pin = dotMesh(colors.alert)
      pin.position.copy(mid)
      pin.scale.setScalar(r * 0.021)
      guide.add(pin)
    }
    if (ui.route === 'prediction' && r && ui.layers.predictions) {
      function pathLine(path: Path, ink: number, dashed: boolean) {
        const points: T.Vector3[] = [],
          a = path.samples
        for (let i = 0; i < a.length; i += 8)
          points.push(project([a[i + 1], a[i + 2], a[i + 3]], r!.input.startJd + a[i] / DAY))
        guide.add(line(points, ink, 0.96, dashed))
      }
      pathLine(r.baseline, colors.baseline, false)
      if (ui.comparison) pathLine(r.modified, colors.modified, true)
      if (getBodyPreview()) return
      const closest = (ui.comparison ? r.modified : r.baseline).closest
      mid = project(closest.p, r.input.startJd + closest.t / DAY)
      const pin = new T.Mesh(
        new T.OctahedronGeometry(1),
        new T.MeshBasicMaterial({
          color: ui.comparison ? colors.modified : colors.baseline,
          wireframe: true,
        }),
      )
      pin.position.copy(mid)
      pin.scale.setScalar(localMode() ? 0.13 : 0.4)
      guide.add(pin)
      const path = ui.comparison ? r.modified : r.baseline,
        limit = path.samples.at(-8)!
      const interval = Math.max(
        900,
        Math.round(closest.distance / Math.max(closest.speed, 1) / 1800) * 900,
      )
      for (const k of [-2, -1, 1, 2]) {
        const t = closest.t + k * interval
        if (t <= 0 || t >= limit) continue
        const point = project(pathState(path, t).p, r.input.startJd + t / DAY)
        const ghost = dotMesh(ui.comparison ? colors.modified : colors.baseline)
        ghost.position.copy(point)
        ghost.scale.setScalar(localMode() ? 0.085 : 0.2)
        guide.add(ghost)
        ghosts.push({ id: 'time-' + k, title: '+' + (t / 3600).toFixed(1) + ' h', point, t })
      }
      if (path.impact) {
        impactPin = project(pathState(path, limit).p, r.input.startJd + limit / DAY)
        const stop = dotMesh(0xff8c7d)
        stop.position.copy(impactPin)
        stop.scale.setScalar(localMode() ? 0.15 : 0.4)
        guide.add(stop)
      }
    }
  }
  function setCamera(center: T.Vector3, offset: T.Vector3, smooth: boolean) {
    aim = center.clone()
    dest = center.clone().add(offset)
    camStart = cam.position.clone()
    aimStart = controls.target.clone()
    tween = smooth && !reduced ? 1 : 0
    if (!tween) {
      controls.target.copy(aim)
      cam.position.copy(dest)
      controls.update()
    }
  }
  function home() {
    focus = false
    focusId = ''
    ui.follow = false
    if (ui.route === 'alerts') {
      const r = Math.max(1.3, (event()?.distanceKm ?? 38000) / 6371)
      setCamera(new T.Vector3(r * 0.14, 0, 0), new T.Vector3(0.18, 1.25, 2.65).multiplyScalar(r), false)
    } else if (ui.route === 'prediction' && localMode()) {
      const run = resources.result
      const direction = vec(toThree(unit(sub(state('sun').p, state(target()).p))))
        .multiplyScalar(0.72)
        .add(new T.Vector3(0.21, 0.48, 0.14))
        .normalize()
      const right = new T.Vector3(direction.z, 0, -direction.x).normalize()
      const up = direction.clone().cross(right),
        points = [new T.Vector3()]
      const preview = getBodyPreview()
      if (preview) points.push(project(preview.p, preview.jd))
      else if (run)
        for (const path of [run.baseline, run.modified])
          points.push(project(path.closest.p, run.input.startJd + path.closest.t / DAY))
      const center = new T.Vector3()
      for (const p of points) center.add(p)
      center.divideScalar(points.length).addScaledVector(right, -1.5)
      const tan = Math.tan((cam.fov * Math.PI) / 360),
        aspect = canvas.clientWidth / Math.max(1, canvas.clientHeight)
      let dist = 5.5
      for (const p of points) {
        const offset = p.clone().sub(center),
          z = offset.dot(direction)
        dist = Math.max(
          dist,
          z + (Math.abs(offset.dot(up)) + 1.1) / (tan * 0.79),
          z + (Math.abs(offset.dot(right)) + 1.1) / (tan * aspect * 0.78),
        )
      }
      setCamera(center, direction.multiplyScalar(dist), false)
    } else {
      const aspect = canvas.clientWidth / Math.max(1, canvas.clientHeight)
      const distance = (ui.scale === 'Physical' ? 465 : 151) * Math.max(1, 1.27 / aspect)
      setCamera(
        new T.Vector3(),
        new T.Vector3(-0.896, 0.57, -0.443).normalize().multiplyScalar(distance),
        false,
      )
    }
  }
  function action(kind: string) {
    if (kind === 'track-test-body') {
      focus = false
      focusId = ''
      return
    }
    if (kind === 'reset') {
      home()
      return
    }
    if (kind === 'focus') {
      focus = true
      focusId = ui.selected
      focusAnchor = state(focusId).p
      const b = byId.get(ui.selected)!,
        o = projectedBody(b)
      const v = cam.position
        .clone()
        .sub(controls.target)
        .normalize()
        .multiplyScalar(Math.max(0.014, scaleOf(b) * 5.6))
      setCamera(o, v, true)
      return
    }
    if (kind === 'in' || kind === 'out') {
      const off = cam.position
        .clone()
        .sub(controls.target)
        .multiplyScalar(kind === 'in' ? 0.72 : 1.38)
      setCamera(controls.target, off, true)
    }
  }
  let startX = 0,
    startY = 0
  const down = (e: PointerEvent) => {
    startX = e.clientX
    startY = e.clientY
    tween = 0
  }
  const up = (e: PointerEvent) => {
    if (ui.route !== 'explore' || Math.hypot(e.clientX - startX, e.clientY - startY) > 5) return
    const r = canvas.getBoundingClientRect(),
      x = e.clientX - r.left,
      y = e.clientY - r.top
    const ray = new T.Raycaster()
    ray.setFromCamera(new T.Vector2((2 * x) / r.width - 1, 1 - (2 * y) / r.height), cam)
    const hit = ray.intersectObjects(
      Array.from(objects.values())
        .filter((o) => o.group.visible)
        .map((o) => o.mesh),
      false,
    )[0]
    if (hit) {
      selectBody(hit.object.userData.bodyId)
      return
    }
    const match = Array.from(coords)
      .filter(([, p]) => Math.hypot(x - p.x, y - p.y) < Math.max(9, p.size))
      .sort((a, b) => a[1].z - b[1].z)[0]
    if (match) selectBody(match[0])
  }
  canvas.addEventListener('pointerdown', down)
  canvas.addEventListener('pointerup', up)
  home()
  return {
    step(dt: number) {
      simTime += dt
      frameCount++
      fpsTime += dt
      if (fpsTime > 0.8) {
        ui.fps = Math.round(frameCount / fpsTime)
        fpsTime = 0
        frameCount = 0
      }
      const preview = ui.route === 'prediction' ? getBodyPreview() : null
      const previewChanged = preview !== lastPreview
      if (previewChanged) {
        const oldUnit = localUnit()
        previewUnit = preview ? length(sub(preview.p, state(target(), preview.jd).p)) / 120 : 0
        if (localUnit() !== oldUnit) lastKey = ''
        lastPreview = preview
      }
      const a = ui.cameraAction
      const actionChanged = a.seq !== lastAction
      if (actionChanged) {
        lastAction = a.seq
        action(a.kind)
        lastKey = ''
      }
      const key = [
        ui.route,
        ui.eventId,
        ui.alertKind,
        ui.selected,
        ui.scale,
        ui.encounterScale,
        ui.quality,
        ui.comparison,
        ui.frame,
        target(),
        !!preview,
        focusId,
        ...Object.values(ui.layers),
      ].join('/')
      const changed = key !== lastKey || lastRun !== resources.result
      const timeChanged = lastTime !== ui.jd
      if (changed || timeChanged) {
        updateBodies()
        lastTime = ui.jd
      }
      if (changed || timeChanged || previewChanged) updateTestBody(preview)
      if (changed) {
        drawGuides()
        lastKey = key
        lastRun = resources.result
      }
      if (preview && previewChanged && !ui.trackTestBody && !prediction.running) {
        const ndc = testBody.group.position.clone().project(cam)
        if (Math.abs(ndc.x) > 0.88 || Math.abs(ndc.y) > 0.84 || ndc.z < 0 || ndc.z > 1)
          startFollowingTestBody()
      }
      followBody(actionChanged && a.kind === 'track-test-body')
      dust.visible = !localMode() && ui.scale === 'Illustrative' && ui.layers.belt
      if (lastQuality !== ui.quality) {
        dust.geometry.setDrawRange(0, ui.quality === 'Low' ? 700 : ui.quality === 'High' ? 6400 : 3400)
        lastQuality = ui.quality
      }
      if (tween > 0) {
        tween = Math.max(0, tween - dt * 2.5)
        const u = 1 - tween * tween * (3 - 2 * tween)
        controls.target.lerpVectors(aimStart, aim, u)
        cam.position.lerpVectors(camStart, dest, u)
      } else if (ui.follow && focusId) {
        const o = objects.get(focusId)!.group.position
        cam.position.add(o.clone().sub(controls.target))
        controls.target.copy(o)
      }
      controls.update()
      cam.updateMatrixWorld()
      const shownRadius = shownBody
        ? testBody.size(
            cam,
            canvas.clientHeight,
            localMode() ? shownBody.radius / localUnit() : (shownBody.radius * 12) / AU,
            preview || ui.comparison ? colors.modified : colors.baseline,
          )
        : 0
      if (simTime - lastLabel > 0.035 || changed || previewChanged) {
        lastLabel = simTime
        coords.clear()
        labelNodes.forEach((n) => (n.style.display = 'none'))
        const order = [byId.get(ui.route === 'explore' ? ui.selected : target())!, ...s.bodies]
        for (const b of new Set(order)) {
          const o = objects.get(b.id)!
          if (o.group.visible)
            label(
              b.id,
              b.name,
              o.group.position,
              scaleOf(b),
              b.id === (ui.route === 'explore' ? ui.selected : target()),
            )
        }
        if (shownBody)
          label(
            'test-body',
            shownBody.name + (preview ? ' · initial position' : ''),
            testBody.group.position,
            shownRadius,
            true,
            startFollowingTestBody,
          )
        if (ui.route === 'alerts' && event())
          label('event', encounterName(event()!.name), mid, 0, true, () => {
            ui.jd = event()!.jd
          })
        if (ui.route === 'prediction' && resources.result && ui.layers.predictions && !preview) {
          label('closest', 'Closest approach', mid, 0.15, true, () => {
            const r = resources.result!
            ui.jd = r.input.startJd + (ui.comparison ? r.modified : r.baseline).closest.t / DAY
            ui.playing = false
          })
          for (const g of ghosts)
            label(g.id, g.title, g.point, 0.075, false, () => {
              ui.jd = resources.result!.input.startJd + g.t / DAY
              ui.playing = false
            })
          if (impactPin)
            label('impact', 'Surface contact', impactPin, 0.15, true, () => {
              const r = resources.result!
              ui.jd = r.input.startJd + (ui.comparison ? r.modified : r.baseline).samples.at(-8)! / DAY
              ui.playing = false
            })
        }
      }
    },
    dispose() {
      scene.background = null
      sky.dispose()
      canvas.removeEventListener('pointerdown', down)
      canvas.removeEventListener('pointerup', up)
      controls.dispose()
      clearGroup(root)
      scene.remove(root)
      assets.dispose()
      labelNodes.forEach((n) => n.remove())
    },
  }
}
