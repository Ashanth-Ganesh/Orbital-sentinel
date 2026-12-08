# Orbital Sentinel

Explore the solar system, inspect archived close approaches, and compare hypothetical orbits in a local mission-control console. The Observatory opens on **25 June 2028 TDB**. Its archive covers **1 June 2028 through 1 June 2030**. The Sandbox runs a separate numerical experiment on a Web Worker.

[Open the GitHub Pages demo](https://ashanth-ganesh.github.io/Orbital-sentinel/). The hosted UI includes all three workspaces and the bundled archive. The optional FastAPI cache and JPL refresh command run locally.

![Orbital Sentinel Explore screen, captured at 1440 by 900](docs/screenshots/explore-1440.png)

| Workspace | What you can do | Screenshots |
| --- | --- | --- |
| Explore | Search 14 bodies, pick one in 3D, focus or follow it, switch scale and layers, and inspect source data. | [1440 × 900](docs/screenshots/explore-1440.png) · [1280 × 720](docs/screenshots/explore-1280.png) |
| Alerts | Filter archived CAD encounters or Sentry summaries. Inspect Apophis’s sampled path and open a copy in Prediction. | [1440 × 900](docs/screenshots/alerts-1440.png) · [1280 × 720](docs/screenshots/alerts-1280.png) |
| Prediction | Create or copy a body, change a Cartesian velocity impulse, run the worker and scrub the baseline and modified paths. | [1440 × 900](docs/screenshots/prediction-1440.png) · [1280 × 720](docs/screenshots/prediction-1280.png) |

## Run the offline demo

Extract [Orbital-Sentinel-offline.zip](release/Orbital-Sentinel-offline.zip). From the extracted directory, start a loopback HTTP server. The ZIP includes the production app, fonts, textures, worker, and snapshot. Python’s standard library is sufficient.

```powershell
# Windows
py -m http.server 4173 --bind 127.0.0.1
```

```sh
# macOS or Linux
python3 -m http.server 4173 --bind 127.0.0.1
```

Open [the local console](http://127.0.0.1:4173). Use a current browser with hardware acceleration for 3D graphics. Localhost provides the secure context required by WebGPU and module workers. An HTTP server is required even when the computer is offline. Press Ctrl+C to stop it.

## Develop and test

Use Node.js 22.12+ or Node 24 LTS, npm, and a current browser. The commands below work in PowerShell and POSIX shells. The first dependency installation needs a network connection or a populated package cache.

```sh
cd frontend
npm ci
npm run dev
```

Open [the Vite development server](http://127.0.0.1:5173). For a production preview, run the following in the frontend directory.

```sh
npm run check
npm test
npm run build
npm run preview
```

Run the browser suite against that build with `npm run test:e2e`. It starts a local preview if needed. The suite can use an installed Windows Chrome. Elsewhere, install Chromium once with `npx playwright install chromium`, or select an installed channel with `PW_CHANNEL`. All test and demo data come from local files.

## GitHub Pages

Pushes to `main` run type checking, unit tests and the static frontend build. The Pages workflow reads the repository’s site path from GitHub and publishes `frontend/dist`. To reproduce the hosted build locally from `frontend`, run `npm run build -- --mode pages --base /Orbital-sentinel/`. [Deployment workflow](.github/workflows/pages.yml)

## Optional read-only API

The frontend opens the bundled archive by default. To read a separately refreshed cache, start FastAPI in a second terminal, then choose **Settings → Read local API cache** in the Vite app. The browser uses the same-origin Vite proxy.

```powershell
# Windows, from the repository root
cd backend
py -3.13 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -e ".[dev]"
.\.venv\Scripts\python.exe -m pytest -q
.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

```sh
# macOS or Linux, from the repository root
cd backend
python3 -m venv .venv
.venv/bin/python -m pip install -e '.[dev]'
.venv/bin/python -m pytest -q
.venv/bin/python -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

Python 3.11+ is supported. With uv installed, `uv sync --locked --extra dev` in `backend` reproduces the locked environment. The optional `assets` extra adds the archive and texture preparation tools. Its machine-readable endpoint reference is available offline at the [local OpenAPI schema](http://127.0.0.1:8000/openapi.json).

To refresh deliberately, set `JPL_CONTACT_EMAIL` in the shell that launches the command and use your actual contact email. From `backend`, run `python -m app.refresh --start 2028-06-01 --days 30` with the project environment activated, or substitute its Python executable from above. The command serializes and validates requests, then replaces the local cache atomically. Source versions, input bounds, the optional cache path, and failure handling are documented in [Data sources](docs/DATA_SOURCES.md).

## Five-minute demonstration

1. In **Explore**, search for Earth or designation 399. Choose **Focus camera**, open **Source & details**, and drag to rotate. Reset the camera and search for Apophis to see its next archived Earth encounter.
2. Open **Alerts** and select **Apophis**. The date moves to 13 April 2029. Compare the CAD center distance and uncertainty with the sampled orbit. Switch to **Sentry archive** to inspect a historical cumulative probability and its impact-year range.
3. In **Prediction**, use **Reset simulation** for the Earth flyby. Note the closest distance, change Δv Y from 110 to 330 m/s, and choose **Run prediction**. Toggle **Compare modified path** and click the distance chart. Select **Earth surface crossing** and run again to see a deterministic surface event and the stopped path.
4. To see your own object, choose **Custom body** under **Test body** and enter a **Body name**. The Prediction camera centers on its labeled starting position. Choose **Run prediction**, then play or scrub the timeline to follow it. Explore lists the astronomical catalog. [Custom body in the 3D viewer](docs/screenshots/prediction-custom.png)

## Controls and troubleshooting

| Control | Behavior |
| --- | --- |
| Drag, right-drag, wheel | Orbit, pan, zoom. The viewport also has zoom, reset, and fullscreen buttons. |
| Catalog, canvas, labels | Select a body. Press `/` in Explore to search. Catalog buttons support Tab and Enter. |
| Follow test body | In Prediction, click the body's label or the crosshair to center the camera on it. Click the crosshair again to release the camera. The body stays visible when prediction paths are hidden. |
| Layers and Settings | Toggle visible features, change physical or illustrative scale, adjust detail, and enable FPS. Display preferences persist locally. |
| Timeline | Play, step, enter a TDB date, change speed, scrub, or reset. Observatory steps one day and Prediction steps one hour. Playback stops at the data boundary. |
| Compact screens | Switch between the view and its panels using the workspace tabs. Scroll inside the catalog or control panels. |
| Graphics unavailable | Try a current browser, enable hardware acceleration, or open `/?renderer=webgl` to force WebGL 2. Data panels and worker results remain usable when graphics initialization fails. |
| An epoch or projection is rejected | Choose an earlier start or shorter horizon. The entire run must fit the snapshot. Invalid or canceled runs retain the previous comparison. |

**Orbital Sentinel is a classroom visualization and simulation tool, not an operational planetary-defense warning system. Official risk information comes from the cited source and may be stale.**

[Architecture](docs/ARCHITECTURE.md) · [Physics and limitations](docs/PHYSICS_AND_LIMITATIONS.md) · [Data sources](docs/DATA_SOURCES.md) · [Asset credits](docs/ASSET_CREDITS.md) · [Validation and performance](docs/VALIDATION.md)
