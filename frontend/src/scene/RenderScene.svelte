<script lang="ts">
  import { onDestroy, untrack } from 'svelte'
  import { useThrelte, useTask } from '@threlte/core/webgpu'
  import type { PerspectiveCamera } from 'three/webgpu'
  import { createScene } from './controller'
  let { overlay }: { overlay: HTMLElement } = $props()
  const { scene, camera, renderer } = useThrelte()
  renderer.setClearColor(0x000000, 0)
  const controller = untrack(() =>
    createScene(
      scene,
      camera.current as PerspectiveCamera,
      renderer.domElement as HTMLCanvasElement,
      overlay,
    ),
  )
  useTask((delta) => controller.step(delta))
  onDestroy(() => controller.dispose())
</script>
