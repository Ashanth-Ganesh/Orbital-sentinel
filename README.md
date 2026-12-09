# Orbital Sentinel

Live Website link - https://ashanth-ganesh.github.io/Orbital-sentinel/

Video Demo -

https://github.com/user-attachments/assets/6fe521eb-4de4-49c7-a7a0-9fa3be2a139d



# Documentation

Orbital Sentinel is a mission control style website for exploring the solar system and asking "what if?" about asteroids. You can move around a 3D model of the solar system, look up close approaches to Earth, and give a simulated object a push to see how its path changes. The bundled data covers 1 June 2028 through 1 June 2030, and the site opens on 25 June 2028.

It has three pages: **Explore**, **Alerts** and **Prediction**.

## Features

### Solar System Explorer

![Solar system explorer with the object catalog, 3D orbital view and object inspector](docs/screenshots/explore-1440.png)\

- **3D view** of 14 bodies: the Sun, eight planets, the Moon, Apophis, Ceres, Pallas and Juno. Drag to rotate, right-drag to pan and scroll to zoom.
- **Object catalog** that can be searched (press `/`), filtered by type and sorted by name or next encounter.
- **Object inspector** showing size, mass, orbital period, distance from the Sun and Earth, speed relative to Earth, data source and next encounter.
- **Focus and follow** to fly to a body and keep the camera on it.
- **Layers** to show or hide planets, moons, small bodies, the asteroid belt, labels and orbits.
- **Two scales:** illustrative, with exaggerated sizes so everything is visible, or physical.

### Timeline

The bar at the bottom of every page moves time. You can play, pause, step, drag the slider or type a date, at speeds from real time up to 7 days per second.

### Observer Visibility

Under the object inspector, this answers "could I see this planet?" from Cincinnati or Greenwich. It considers the planet's height above the horizon, how dark the sky is, how close the planet is to the Sun and how bright it is. It covers seven planets from 25 June to 2 July 2028.

### Close Approach Alerts

![Encounter monitor showing Apophis passing Earth, next to the list of close approaches](docs/screenshots/alerts-1440.png)\

- **Three archived Earth flybys:** 2001 WN5, Apophis and 2001 AV43.
- **Details** for each one: date, distance, speed, uncertainty and NASA/JPL orbit solution.
- **3D encounter view.** Apophis has its path drawn. The dashed ring marks the closest distance.
- **Filters** by name, target and date.
- **Open in Prediction** sends an encounter to the sandbox.

Apophis passes about 38,000 km from Earth's center, roughly a tenth of the distance to the Moon.

### Impact Risk Records

The **Sentry archive** tab on the Alerts page shows three historical risk summaries from NASA/JPL, with impact probability, possible impact years, Torino hazard rating and last observation. These are published examples, not current warnings.

### Trajectory Prediction

![Trajectory prediction showing the baseline and modified paths, the distance chart and the controls](docs/screenshots/prediction-1440.png)\

- **Scenarios:** Earth flyby, Earth surface crossing, lunar flyby, a custom body, or a copy of one of the four small bodies.
- **Velocity change (Δv):** choose its direction, size and timing.
- **Two paths:** the solid line is the original (baseline) and the dashed purple line includes the change (modified).
- **Results:** closest approach, whether there is an impact, and a chart of distance over time. Click the chart to jump to that moment.
- **Run length** from 7 to 365 days, with a cancel button for long runs.

When you use **Open in Prediction**, a change of 110 m/s is already filled in. Set it to zero to see the original path only.

**Try deflecting an impact:** pick **Earth surface crossing**, set Δv Y to 330 m/s and run it. Turn **Compare modified path** off to see the hit, then on to see the miss.

### Custom Bodies

![A custom body named Aster labeled at its starting position](docs/screenshots/prediction-custom.png)\

Choose **Custom body** and set its name, position, velocity, mass, radius and composition. It is labeled in the 3D view before you run it, and the camera can follow it along its path. Mass and composition are descriptive and do not change the motion.

### Settings

The settings button at the top right sets graphics quality, scale and a frame rate display, and shows where the data comes from. Display choices are saved in your browser. The layout also adapts to small screens.

## Technical Overview

| Part | Technology |
| --- | --- |
| Interface | Svelte 5 and TypeScript |
| 3D graphics | Three.js and Threlte (WebGPU, with WebGL 2 as a fallback) |
| Physics | TypeScript running in a Web Worker |
| Data | A bundled JSON snapshot |
| Optional backend | Python and FastAPI |
| Hosting | GitHub Pages |

**Data.** Positions are precomputed every six hours from NASA/JPL sources, with five-minute samples around the Apophis flyby. The app fills in the gaps smoothly as time plays, so it runs without a server.

**Physics.** The simulated object is pulled by the gravity of the Sun, the eight planets and the Moon. Its path is calculated in small steps, which get shorter near large bodies, with collision checks between steps. Running this in a Web Worker keeps the page responsive.

**Project layout**

```
frontend/   website, 3D scene and physics
backend/    optional data service and NASA/JPL refresh command
data/       source data for the snapshot
scripts/    builds the data, textures and offline ZIP
docs/       detailed documentation
```

More detail: [Architecture](docs/ARCHITECTURE.md) · [Physics and limitations](docs/PHYSICS_AND_LIMITATIONS.md) · [Data sources](docs/DATA_SOURCES.md) · [Asset credits](docs/ASSET_CREDITS.md) · [Validation and performance](docs/VALIDATION.md)

## Run locally

For an offline demo, extract the [portable release](release/Orbital-Sentinel-offline.zip). From the extracted folder, run `python -m http.server 4173 --bind 127.0.0.1` and open the [local site](http://127.0.0.1:4173/). The ZIP includes the astronomical archive, 3D textures, fonts and physics worker.

For development, use Node.js 22.12 or later. From `frontend`, run `npm ci`, then `npm run dev`. Run `npm run check`, `npm test`, `npm run build` and `npm run test:e2e` to verify the app. The browser suite can also run inside VS Code's Integrated Browser. [Browser test setup](docs/VALIDATION.md#testing-in-vs-code)

To test **Read local API cache**, install the Python service with `python -m pip install -e .` in a virtual environment in `backend`, then run `python -m uvicorn app.main:app --host 127.0.0.1 --port 8000`. The Vite server forwards the app's API requests to that port.

## Sketches

![alt text](image.png)

![alt text](image-1.png)

## AI Use

AI was used extensively for the rendering and physics engine.

## Future Work

Add more alerts of close encounters in the future. 

Add more famous space objects.

Deflection Tests, like the NASA dart mission. 
