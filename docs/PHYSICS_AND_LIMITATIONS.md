# Physics and limitations

## Frames, samples and time

The numerical engine uses kilometers, seconds, kilograms, and GM in km³/s². Geometric states share the solar-system barycenter and mean J2000 ecliptic axes. Input dates, playback labels and source approach times use TDB. Calendar text uses uniform 86,400-second Julian days. A UTC-style formatter supplies calendar fields only. The app makes no civil UTC conversion.

The Observatory uses cubic Hermite interpolation of positions and endpoint velocities between cached samples. The derivative of the same interpolant supplies velocity. The five-minute Apophis segment takes precedence inside its coverage. Requests outside the snapshot are rejected, and the playback clock stops at its limits.

## Restricted gravity

One body moves as a test particle through the time-dependent gravitational field of the Sun, eight planets and the Moon. For each external source, acceleration is GM multiplied by its displacement from the particle and divided by the cube of their separation. Sources follow their interpolated ephemerides. User-entered mass and composition are descriptive and do not feed back into their motion. A zero-radius body uses the point-particle surface criterion.

Velocity Verlet evaluates the external field at both ends of each step. Dynamics use elapsed seconds relative to the run epoch. The step ceiling is 1,800 seconds. Relative crossing time and gravitational timescale reduce it near sources. Near a body, step doubling compares one full step with two half steps. The default local positional tolerance is 0.025 km. The controller enforces an approximately 0.02-second refinement floor, a 600,000-iteration cap and a 65-second budget per branch. An intervention splits the step at its exact time and converts its Cartesian Δv from m/s to km/s.

## Encounters and outcomes

The solver checks initial overlaps before gravity evaluation. For each interval it minimizes the relative line segment, estimates a curvature margin and refines candidate minima using dense Hermite interpolation. It brackets the first surface crossing and checks all gravitational sources for the earliest event. The trajectory stops at that event. Near tangencies or exhausted local accuracy can produce an indeterminate result. Display sampling preserves contact, the closest point, and the intervention time. The chart uses center distance on a logarithmic vertical axis.

Center distance is the separation of centers. Nominal surface clearance subtracts the two adopted physical radii. The selected target controls the reported closest approach. A different source may still be the first collision. A deterministic outcome applies only to the simulated interval. The app computes no statistical impact probability from these runs.

## What the display represents

- The overview maps heliocentric radius to `20 × ln(1 + 3.8 × radius_AU)` display units and exaggerates body sizes and the lunar separation. The same radial transform is applied to osculating orbit guides. The guide is an instantaneous two-body ellipse.
- Physical mode uses linear distances and physical radii where known. CPU double precision handles origin subtraction before GPU conversion. The ecliptic-to-render mapping is `(x, z, −y)`. Target-relative prediction subtracts the selected body at **each trajectory sample’s epoch**.
- Prediction gives the test body a minimum on-screen size so it can be located at astronomical distances. Its position follows the chosen trajectory and the collision calculation uses the entered radius. Before a run, the label identifies the draft's initial position at its entered epoch.
- Archive Alerts starts with linear distances and physical radii. Its independent Layers menu can exaggerate the target’s radius. A scalar encounter has a distance guide with an arbitrary direction. Apophis additionally has a sampled SPK trajectory. The gold marker denotes the archived encounter. Point markers, timestamp markers, names and pick areas are graphical annotations.
- The star background and belt are illustrative. Planetary texture orientation, illumination, rotation, atmosphere and brightness serve visual identification. The sky is not an observer star chart.
- Observer estimates require adequate altitude, Sun altitude at or below −12°, solar elongation of at least 30°, and a magnitude estimate. The default minimum altitude is 15°. A candidate with V ≤ +6 may be visible to the unaided eye under dark skies. A fainter object passing the geometry tests may require a telescope. Weather, atmospheric extinction, obstructions and light pollution can change actual visibility.

## Accuracy limits

The worker omits relativity, gravitational harmonics, atmospheres, radiation pressure, outgassing, Yarkovsky acceleration and mutual perturbations from the test particle. It uses spherical collision surfaces. Adaptive steps and externally moving sources do not guarantee test-particle energy conservation. Numerical tolerance is a local error control, not a confidence interval or an absolute accuracy guarantee.

The source archive contains historical solutions, approximate orbital elements for three main-belt objects, giant-planet barycenters, and two different planetary kernel generations in the Apophis comparison. Source uncertainty is available for CAD close approaches. A three-dimensional covariance, Monte Carlo model, operational warning feed and destruction model are outside this release. Measured errors for the isolated orbit, refined encounters, sampled ephemerides, and two seven-day propagation comparisons appear in [Validation](VALIDATION.md).
