import * as T from 'three/webgpu'
import {
  cameraPosition,
  color,
  dot,
  float,
  mix,
  normalWorld,
  positionWorld,
  texture,
  uniform,
} from 'three/tsl'
import type { Body } from '../types'
import { smallBody } from '../services/format'

export const radii: Record<string, number> = {
  sun: 6.4,
  mercury: 1.3,
  venus: 2.05,
  earth: 2.9,
  moon: 0.85,
  mars: 1.75,
  jupiter: 4.9,
  saturn: 3.8,
  uranus: 2.7,
  neptune: 2.65,
}
export function seeded(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
}
export function makeAssets() {
  const cache = new Map<string, T.Texture>()
  const loader = new T.TextureLoader()
  function map(id: string) {
    if (!cache.has(id)) {
      const m = loader.load(import.meta.env.BASE_URL + 'textures/' + id + '.webp')
      m.colorSpace = T.SRGBColorSpace
      cache.set(id, m)
    }
    return cache.get(id)!
  }
  const c = document.createElement('canvas')
  c.width = c.height = 256
  const ctx = c.getContext('2d')!,
    g = ctx.createRadialGradient(128, 128, 0, 128, 128, 128)
  for (const [stop, alpha] of [
    [0, 0.1],
    [0.16, 0.23],
    [0.23, 0.56],
    [0.29, 0.29],
    [0.48, 0.07],
    [0.77, 0.015],
    [1, 0],
  ])
    g.addColorStop(stop, 'rgba(255,128,31,' + alpha + ')')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 256, 256)
  const corona = new T.CanvasTexture(c)
  corona.colorSpace = T.SRGBColorSpace
  const sphere = new T.SphereGeometry(1, 72, 48),
    overviewSphere = new T.SphereGeometry(1, 32, 22)
  function body(b: Pick<Body, 'id' | 'tilt'>, minor = smallBody(b.id)) {
    const group = new T.Group(),
      direction = uniform(new T.Vector3(-0.8, 0.3, 0.55))
    const surface = minor ? 'moon' : b.id
    const bindings = new Map<string, ReturnType<typeof texture>>()
    const bind = (name: string) => {
      const node = texture(map('overview/' + name))
      bindings.set(name, node)
      return node
    }
    const base = bind(surface)
    const geo = minor ? new T.IcosahedronGeometry(1, 2) : overviewSphere
    if (minor) {
      const pos = geo.attributes.position
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i),
          y = pos.getY(i),
          z = pos.getZ(i),
          r = 0.89 + 0.1 * Math.sin(4 * x + 3 * y) * Math.cos(5 * z) + 0.06 * Math.sin(8 * y - 2 * x)
        pos.setXYZ(i, x * r * 1.18, y * r * 0.83, z * r)
      }
      geo.computeVertexNormals()
    }
    const mat = new T.MeshBasicNodeMaterial()
    const light = dot(normalWorld, direction),
      day = light.smoothstep(-0.13, 0.78)
    const rim = float(1).sub(dot(normalWorld, cameraPosition.sub(positionWorld).normalize()).max(0))
    if (b.id === 'sun') mat.colorNode = base.rgb.mul(1.2).add(color('#ff9b28').mul(rim.pow(2).mul(0.65)))
    else if (b.id === 'earth') {
      const clouds = bind('clouds').r.mul(0.77)
      const eye = cameraPosition.sub(positionWorld).normalize()
      const ocean = base.b.sub(base.r).mul(8).clamp()
      const glint = dot(normalWorld, direction.add(eye).normalize()).max(0).pow(48).mul(ocean).mul(day)
      mat.colorNode = mix(base.rgb, color('#f0f7ff'), clouds)
        .mul(day.mul(1.14).add(0.09))
        .add(
          bind('night')
            .rgb.mul(float(1).sub(light.smoothstep(-0.18, 0.14)))
            .mul(0.9),
        )
        .add(color('#91b8d0').mul(glint).mul(0.28))
        .add(color('#489dff').mul(rim.pow(3.5)).mul(day.mul(0.64).add(0.28)))
    } else
      mat.colorNode = base.rgb
        .mul(day.mul(1.2).add(0.095))
        .add(color('#536786').mul(rim.pow(5)).mul(0.07))
    const mesh = new T.Mesh(geo, mat)
    mesh.userData.bodyId = b.id
    mesh.rotation.z = (-(b.tilt ?? 10) * Math.PI) / 180
    group.add(mesh)
    if (b.id === 'earth') {
      const air = new T.MeshBasicNodeMaterial({
        transparent: true,
        depthWrite: false,
        side: T.BackSide,
        blending: T.AdditiveBlending,
      })
      air.colorNode = color('#519aff')
      air.opacityNode = float(1)
        .sub(dot(normalWorld, positionWorld.sub(cameraPosition).normalize()).abs())
        .clamp()
        .pow(9)
        .mul(0.46)
      const shell = new T.Mesh(sphere, air)
      shell.scale.setScalar(1.023)
      group.add(shell)
    }
    if (b.id === 'saturn') {
      const ring = new T.RingGeometry(1.23, 2.32, 100)
      const p = ring.attributes.position,
        uv = ring.attributes.uv
      for (let i = 0; i < p.count; i++)
        uv.setXY(i, (Math.hypot(p.getX(i), p.getY(i)) - 1.23) / 1.09, 0.5)
      const ringMesh = new T.Mesh(
        ring,
        new T.MeshBasicMaterial({
          map: map('rings'),
          side: T.DoubleSide,
          transparent: true,
          depthWrite: false,
          color: 0xb8ab91,
        }),
      )
      ringMesh.rotation.x = -Math.PI / 2
      ringMesh.rotation.y = -0.46
      group.add(ringMesh)
    }
    if (b.id === 'sun') {
      const glow = new T.Sprite(
        new T.SpriteMaterial({
          map: corona,
          transparent: true,
          depthWrite: false,
          blending: T.AdditiveBlending,
        }),
      )
      glow.scale.set(8.6, 8.6, 1)
      group.add(glow)
    }
    let detailed = false
    function detail(active: boolean) {
      if (minor || active === detailed) return
      detailed = active
      mesh.geometry = active ? sphere : overviewSphere
      for (const [name, node] of bindings) {
        node.value = map((active ? '' : 'overview/') + name)
        if (!active) {
          cache.get(name)?.dispose()
          cache.delete(name)
        }
      }
      mat.needsUpdate = true
    }
    return { group, mesh, direction, detail }
  }
  return {
    body,
    dispose() {
      sphere.dispose()
      overviewSphere.dispose()
      corona.dispose()
      cache.forEach((t) => t.dispose())
    },
  }
}
export function line(points: T.Vector3[], ink: number, alpha = 1, dashed = false) {
  const mat = dashed
    ? new T.LineDashedMaterial({
        color: ink,
        transparent: true,
        opacity: alpha,
        dashSize: 0.46,
        gapSize: 0.29,
        depthWrite: false,
      })
    : new T.LineBasicMaterial({ color: ink, transparent: true, opacity: alpha, depthWrite: false })
  const obj = new T.Line(new T.BufferGeometry().setFromPoints(points), mat)
  if (dashed) obj.computeLineDistances()
  return obj
}
export function clearGroup(g: T.Group) {
  g.traverse((o) => {
    if (o instanceof T.Mesh || o instanceof T.Line || o instanceof T.Points || o instanceof T.Sprite) {
      if (!(o instanceof T.Sprite)) o.geometry.dispose()
      for (const m of Array.isArray(o.material) ? o.material : [o.material]) m.dispose()
    }
  })
  g.clear()
}
export function belt() {
  const random = seeded(407),
    a = new Float32Array(6400 * 3),
    colors = new Float32Array(a.length)
  for (let i = 0; i < a.length; i += 3) {
    const theta = random() * Math.PI * 2,
      r = 20 * Math.log1p(3.8 * (2.1 + random() * 1.25))
    a[i] = r * Math.cos(theta)
    a[i + 1] = (random() + random() + random() - 1.5) * 2.2
    a[i + 2] = r * Math.sin(theta)
    const lum = 0.07 + random() ** 4 * 0.42
    colors.set([lum, lum * 0.88, lum * 0.78], i)
  }
  const geom = new T.BufferGeometry()
  geom.setAttribute('position', new T.BufferAttribute(a, 3))
  geom.setAttribute('color', new T.BufferAttribute(colors, 3))
  return new T.Points(
    geom,
    new T.PointsMaterial({
      size: 0.115,
      sizeAttenuation: true,
      vertexColors: true,
      transparent: true,
      opacity: 0.69,
      depthWrite: false,
    }),
  )
}
