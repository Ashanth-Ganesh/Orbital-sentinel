# Validation and performance

The release was tested on 7–8 December 2026 on Windows 11 x64, with Node.js 24.13.0, Python 3.13.5 and Chrome 158.0.8127.108. The production preview and the separately extracted ZIP both served the same bundled astronomical archive.

## Release checks

| Check | Result |
| --- | --- |
| `npm run check` | Svelte and strict TypeScript checking finished with zero errors and zero warnings. |
| `npm test` | 23 tests passed across physics, trajectory playback, ephemeris interpolation, visibility, and units. |
| `python -m pytest -q tests` | All eight API, provider, and cache tests passed. Starlette’s test client emitted one deprecation warning about its AnyIO import. |
| `ruff check` and `ruff format --check` | All backend and preparation-script checks passed. All 11 Python files matched the formatter. |
| `npm run build` | Vite produced a static app and a separate 5.60 kB numerical worker. The lazy-loaded Three.js bundle is 1.40 MB minified, 376.56 kB gzip, which triggers Vite’s default size advisory. |
| `npm run test:e2e` | All ten Playwright journeys passed against the production build. The suite checks for uncaught page errors and requests outside the configured site. |
| Portable release | The packager verified the CRCs, names and contents of all 59 entries. The extracted app passed the browser journeys on a separate Python HTTP server. The ZIP is 6,719,214 bytes. |
| Pages build | All ten browser journeys passed with the UI mounted at `/Orbital-sentinel/`. The suite rejects asset requests outside the test site’s origin or path. |

One browser test creates and names a custom body, checks its initial marker in both camera frames, hides the trajectory lines, runs the worker, and steps the clock with the camera released to confirm the marker moves. It then tracks the body to the end of the run and verifies that returning from Explore restores it. Two unit tests cover draft validity, trajectory selection, and the position and epoch at surface contact.

The other browser tests exercise selection across all eight planets, catalog sorting, keyboard navigation, picking, camera focus, scale and layer switches, timeline limits, site selection, archive filters, CAD-to-sandbox copying, a real worker run, an altered impulse, the distance chart, and a surface crossing. They also exercise cancellation, stale and invalid input, injected worker failure, preference persistence, an unavailable graphics backend, a failed snapshot request and recovery. Compact desktop and 390 × 844 mobile layouts were checked for access to all three workspaces and horizontal overflow.

The default renderer initialized WebGPU. Forcing `?renderer=webgl` exercised WebGL 2 and a real canvas pick. A separate local Chrome check loaded the optional FastAPI cache through Settings, received HTTP 200 with 14 bodies and three approaches, ran Prediction and restored the bundled archive with zero page errors. The screenshots show each workspace at 1440 × 900 and 1280 × 720, plus a named custom body at its starting position. [Screenshot gallery](../README.md)

## Scientific checks

The interpolation test evaluates the DE421 kernel directly at JD 2461923.637 TDB, between samples used by the app. The Euclidean position differences were 0.000472 km for Earth, 0.014270 km for the Moon and 0.002609 km for Mercury. This measures interpolation error for that epoch. The sampled values are available in the [holdout file](../data/de421-holdout.json).

The isolated two-body control starts with a 12,000 km circular orbit. Each run covers one analytic period. Both step sizes satisfy the 0.1% radial and energy regression threshold.

| Steps per period | Maximum relative radial error | Maximum relative specific-energy error |
| --- | ---: | ---: |
| 1,000 | 1.97390 × 10⁻⁵ | 3.89614 × 10⁻¹⁰ |
| 2,000 | 4.93479 × 10⁻⁶ | 2.43493 × 10⁻¹¹ |

The following baseline runs start on 25 June 2028 TDB. The default uses a 1,800 s step ceiling and 0.025 km local positional tolerance. The refinement uses 900 s and 0.008 km. Both settings yielded the same event classifications.

| Synthetic scenario | Result | Center distance | Time after start | Change in center distance under refinement |
| --- | --- | ---: | ---: | ---: |
| Earth flyby | Clear for the simulated interval | 25,002.206 km | 61,472.58 s | 0.08079 km |
| Earth surface crossing | Projected surface contact | 6,371.0884 km | 59,361.30 s | < 0.000001 km |
| Lunar flyby | Clear for the simulated interval | 9,792.983 km | 33,885.28 s | 0.01524 km |

The surface-crossing distance is fixed by the adopted radii. Other regressions cover a crossing between two outside endpoints, initially overlapping bodies, a tangency, a stationary relative segment, multiple potential targets, and applying the velocity change at its exact epoch.

- **Apophis.** A seven-day baseline started three days before the archived 2029 encounter. Without feeding the asteroid’s later states to the solver, its final position differed by **17.497 km** from JPL solution 220. Its modeled minimum Earth center distance was **38,011.326 km**. The independently published CAD example uses solution 206 and reports **38,013 km** rounded. The worker uses restricted forces and a DE421 planetary background, while the asteroid solution used DE441. [Source and frame details](DATA_SOURCES.md)
- **Moon.** A seven-day test-particle propagation from a cached lunar state, with lunar self-gravity excluded, finished **0.745 km** from the DE421 lunar endpoint. These two comparisons quantify specific seven-day windows. Accuracy over a year depends on the orbit, forces and encounters. [Model limitations](PHYSICS_AND_LIMITATIONS.md)

## Interactive performance

The default Medium preset used WebGPU on the Intel Iris Xe adapter, reported by the renderer as `intel gen-12lp`. Chrome also enumerated an RTX 3050 Ti Laptop GPU. The test measured the Intel path. Each sample used a fresh page at device pixel ratio 1, moved the camera for roughly 2.3 s, focused five objects, ran both branches of a 365-day sandbox experiment, and switched workspaces four times. [Raw measurements and device drivers](performance.json)

| Browser size | 3D canvas size | Animation callbacks/s during orbit | 95th percentile callback interval | Five focuses | 365-day worker / UI wall time | UI callbacks during run | Four workspace switches |
| --- | --- | ---: | ---: | ---: | ---: | ---: | --- |
| 1440 × 900 | 837 × 521 | 165.4 | 6.2 ms | 1,574 ms | 259 / 300 ms | 46 | 92, 49, 140, 47 ms |
| 1920 × 1080 | 1244 × 692 | 165.5 | 6.2 ms | 1,482 ms | 266 / 304 ms | 45 | 60, 59, 164, 54 ms |

The largest main-thread animation callback gap during the long run was 15.5 ms at 1440 and 22.2 ms at 1920. Focus totals include a deliberate 220 ms between selections for detail-map loading. Route timings include the click and two animation callbacks. Headless browser callback cadence measures responsiveness. Sustained displayed frame rate, full-screen GPU time, power draw and thermal behavior require separate measurements on the presentation hardware.

## Reproduce the checks

Run the commands in the [setup guide](../README.md). For numerical values, run `npm test -- --reporter=verbose --disableConsoleIntercept` from `frontend`. With the production preview running on port 4173, `node scripts/capture.mjs` regenerates all seven screenshots, `node scripts/capture.mjs --prediction` captures the three Prediction views, and `node scripts/benchmark.mjs` rewrites the raw performance report.

To verify the portable ZIP, run `python scripts/package_offline.py` after building. Extract the ZIP to an empty directory, set `ORBITAL_RELEASE_DIR` to its absolute path and run `npm run test:e2e` from `frontend`. The suite starts and stops its own Python server on port 4174.

To check an already running deployment, set `ORBITAL_TEST_URL` to the full site URL with its trailing slash and run the same browser suite.

| Artifact | SHA-256 |
| --- | --- |
| [Offline ZIP](../release/Orbital-Sentinel-offline.zip) | `3f3f711a1e52a6f4214494fb052732e531a32b06182e497a0ee09de24a049a8b` |
| [Bundled snapshot](../frontend/public/data/snapshot.json) | `57e4ee2d0eba8351157f7c66ff8af1154a5586c764da26879e258b4f33523d11` |

An independent build installed all 88 locked npm packages from the local package cache using `npm ci --offline`, passed type checking and all 23 frontend tests, then rebuilt the ZIP with an identical SHA-256. Regenerating the astronomical snapshot from its pinned inputs also reproduced its checksum.

The provider tests use recorded examples and simulated HTTP responses for complete ingestion, changed signatures, retry limits, failure and cache retention. A fresh JPL network ingestion still requires a user-supplied contact email. Usability evidence consists of the automated journeys and visual inspection of the screenshots. No classmate sessions were conducted.
