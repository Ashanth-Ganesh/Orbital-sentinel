import * as T from 'three/webgpu'
import type { makeAssets } from './materials'

export function createTestBodyMarker(assets: ReturnType<typeof makeAssets>) {
  const rock = assets.body({ id: 'sandbox-body', tilt: 12 }, true)
  const corners: T.Vector3[] = []
  for (const x of [-1, 1])
    for (const y of [-1, 1])
      corners.push(
        new T.Vector3(x * 0.58, y, 0),
        new T.Vector3(x, y, 0),
        new T.Vector3(x, y, 0),
        new T.Vector3(x, y * 0.58, 0),
      )
  const outline = new T.LineSegments(
    new T.BufferGeometry().setFromPoints(corners),
    new T.LineBasicMaterial({ depthTest: false, depthWrite: false, transparent: true }),
  )
  // Keep the position cue readable even behind an exaggerated planet in the overview.
  outline.renderOrder = 20
  const group = new T.Group()
  group.add(rock.group, outline)
  group.visible = false

  function size(camera: T.PerspectiveCamera, height: number, physicalRadius: number, ink: number) {
    const distance = camera.position.distanceTo(group.position)
    const unitsPerPixel = (2 * distance * Math.tan((camera.fov * Math.PI) / 360)) / Math.max(1, height)
    const radius = Math.max(physicalRadius, 7 * unitsPerPixel)
    rock.group.scale.setScalar(radius)
    outline.quaternion.copy(camera.quaternion)
    outline.scale.setScalar(radius * 1.25 + 2 * unitsPerPixel)
    outline.material.color.setHex(ink)
    return radius
  }
  return { group, direction: rock.direction, size }
}
