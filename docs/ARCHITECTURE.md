# Architecture

Orbital Sentinel consists of a static Svelte 5 application, a dedicated numerical worker, and an optional loopback FastAPI service. All three screens use the same immutable snapshot, selected epoch, and persistent Threlte canvas. The browser fetches its own local assets. Only the explicitly invoked Python ingestion command contacts JPL.

```mermaid
flowchart LR
    Kernel[Archived JPL kernels and documented examples] --> Generator[Offline archive builder]
    Generator --> Bundle[Bundled snapshot]
    Providers[JPL services] --> Refresh[Serial refresh CLI]
    Refresh --> Cache[Validated local JSON cache]
    Cache --> API[Read-only FastAPI]
    Bundle --> State[Svelte application state]
    API --> State
    State --> Panel[Catalog, alerts and controls]
    State --> Scene[Persistent Threlte and Three.js scene]
    State --> Worker[Dedicated prediction worker]
    Worker -->|Transferred Float64 buffers| State
```

## Runtime boundaries

| Location | Responsibility |
| --- | --- |
| `frontend/src/App.svelte`, `state/` | Hash navigation, bounded playback, selection, settings, snapshot replacement, run IDs and worker lifecycle. The application clock updates independently of the draw loop. |
| `components/`, `routes/` | Searchable catalog, scientific inspector, observer window, event filters, timeline, scenario editing, results, and keyboard-accessible distance chart. |
| `scene/` | Renderer initialization and backend reporting, orbit controls, camera transitions, picking, label decluttering, textures, lighting, orbit geometry, and coordinate transforms. |
| `engine/` | Pure double-precision interpolation, gravity, integration, event detection, trajectory playback, unit conversions and observing criteria. |
| `workers/simulation.worker.ts` | Validates the experiment, propagates both branches, throttles progress messages and transfers completed numerical buffers. |
| `backend/app/` | Read-only endpoints, Pydantic validation, source-specific parsers, cache access and the administrative refresh command. |
| `data/`, `scripts/` | Reproducible archive inputs, independent sample evaluations, archive/texture generation, and a verified offline ZIP builder. |

## Rendering and interaction

The installed Threlte release provides `@threlte/core/webgpu`. Its Canvas owns initialization, resizing and frame scheduling. One scene controller creates Three.js bodies, TSL materials, orbit lines and markers. Screens change the coordinate view and the panel layout. A new snapshot replaces the canvas and disposes the previous scene resources. The renderer uses WebGPU where available and supports a separately tested WebGL 2 backend. [Threlte WebGPU reference](https://threlte.xyz/docs/reference/core/webgpu/) · [Three.js renderer reference](https://threejs.org/docs/pages/WebGPURenderer.html)

The controller reads the clock and raw numeric arrays directly. The UI receives low-frequency state such as selection and diagnostics. Projected label elements are reused, and raycasting has a screen-space fallback for small objects. Focus, pan and zoom operate on display coordinates. The physics input always retains its original units and frame.

Prediction renders one sandbox body independently of the trajectory lines. While the user edits its starting position, the viewer projects the draft at its own epoch. After a run, it interpolates the selected branch at the playback time and holds the last sample at surface contact. A textured mesh, a screen-sized reticle, and the body name identify it in either camera frame. Camera tracking preserves the viewing angle and zoom as the body moves.

The scene uses local 512-pixel overview maps and promotes the focused body to its 2K map on Medium and High. Superseded detail textures are disposed. Earth combines day imagery, illumination-masked city lights, cloud opacity, approximate ocean highlights and a thin atmospheric shell. Saturn uses a radial alpha texture. A seeded point cloud depicts the illustrative belt. Low, Medium and High draw 700, 3,400 and 6,400 belt points and cap the device pixel ratio at 1, 1.5 and 2 respectively.

## Worker transactions

Every request carries a monotonically increasing ID. The active worker computes the baseline and modified scenarios against the same ephemerides. A result contains a copy of the parameters, elapsed compute time, outcome and closest approach per path, and transferred eight-column Float64 samples. Each sample contains elapsed seconds, three position components, three velocity components, and target center distance.

Cancel terminates the worker immediately. Obsolete IDs are ignored. Invalid input, worker errors or cancellation preserve the previous successful result, and changing inputs marks that result stale. Selecting an archived event can copy a sampled body state into the sandbox. An encounter with only scalar data can seed an explicitly labeled analogue with an assumed orientation.

## Cache and distribution

The refresh CLI constructs an entire candidate snapshot before an atomic replacement. The service caches a validated snapshot in memory, records refresh failures separately, and reports stale data. An absent local cache falls back to the bundled archive. Browser-side source changes are explicit and preserve the last valid dataset on error. No credentials or upstream proxy endpoints are exposed by the app.

To regenerate the bundle, install the backend `assets` extra and run `python scripts/build_snapshot.py` from the root using the project environment. `scripts/prepare_assets.py` prepares the credited textures. After `npm run build`, `python scripts/package_offline.py` verifies every entry against the production build and writes the portable ZIP. The two dependency lockfiles are `frontend/package-lock.json` and `backend/uv.lock`.
