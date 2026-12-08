# Astronomical data and provenance

The offline release was assembled on **7 December 2026**. Playback covers **1 June 2028 through 1 June 2030 TDB**. A playback date identifies the modeled epoch. The assembly date identifies this classroom release. The published CAD and Sentry examples do not supply a live retrieval timestamp.

| Data shown | Source and processing |
| --- | --- |
| Sun, Mercury, Venus, Earth, Mars, Moon | Geometric DE421 vectors sampled at six-hour intervals. Earth and Moon use their individual geocentric-system segments. The kernel is distributed by the pinned `skyfield-data` package. [JPL planetary and lunar ephemerides](https://ssd.jpl.nasa.gov/planets/eph_export.html) · [Skyfield data archive](https://pypi.org/project/skyfield-data/7.0.0/) |
| Jupiter, Saturn, Uranus, Neptune | DE421 supplies system barycenters for these four bodies. The inspector identifies that approximation. Point-source GM values represent the giant-planet systems. [JPL astrodynamic parameters](https://ssd.jpl.nasa.gov/astro_par.html) |
| Physical properties | Mean radii, masses, orbital periods, and published gravitational parameters. Displayed diameters are twice the adopted radius. Qualitative composition and graphical tilts are reference descriptions. Missing values remain unknown. [JPL planetary parameters](https://ssd.jpl.nasa.gov/planets/phys_par.html) · [JPL satellite parameters](https://ssd.jpl.nasa.gov/sats/phys_par/) · [NASA Ceres facts](https://science.nasa.gov/dwarf-planets/ceres/facts/) |
| Apophis | Archived JPL orbit solution 220, generated 25 June 2024 with DE441. The kernel specifies Sun-centered J2000 vectors for SPK target 2099942. The builder rotates them to the J2000 ecliptic and adds the DE421 Sun state. The display uses a six-hour grid with a five-minute refinement over 11–15 April 2029. Mixing planetary kernel versions limits absolute accuracy. The CAD record below uses its own solution 206. [JPL Apophis archive](https://ssd.jpl.nasa.gov/ftp/eph/small_bodies/apophis/) · [Binary mirror and conversion context](https://jorbit.readthedocs.io/en/latest/tutorials/skip_tests/apophis_flyby.html) · [NASA Apophis facts](https://science.nasa.gov/solar-system/asteroids/apophis-facts/) |
| Ceres, Pallas, Juno | Approximate two-body ellipses derived from JPL’s numbered asteroid examples at MJD 55400 TDB. The builder solves Kepler’s equation and adds the barycentric Sun. These old elements can accumulate substantial positional error. [JPL element table and field definitions](https://ssd.jpl.nasa.gov/sb/elem_tables.html) |
| Three Earth approaches | The CAD v1.5 documentation gives 2001 WN5, Apophis and 2001 AV43 as sample records. The app preserves the solution ID, JD TDB, center distance, 3σ limits, time uncertainty and relative speed. One AU equals 149,597,870.7 km. The classroom archive has no lunar CAD examples. [JPL CAD sample](https://ssd-api.jpl.nasa.gov/doc/cad.html#sample-data-output) |
| Three Earth risk summaries | JPL Sentry v2.0 Mode S documentation examples for 1979 XB, 1994 GK, and 2000 SB45. The source probability is cumulative across that record’s virtual impactors and years. It is stored as a fraction and formatted once as a percentage. These historical examples cannot establish current risk. [JPL Sentry summary fields](https://ssd-api.jpl.nasa.gov/doc/sentry.html) |
| Observer visibility | Hourly site samples over 25 June–2 July 2028 TDB for seven other planets at Cincinnati and Greenwich. Skyfield computes apparent altitude, solar altitude and separation, and estimates V magnitude using its planetary magnitude models. The UI displays the nearest sample’s actual timestamp. Outside this window or for a missing object the result is unknown. [Skyfield positions](https://rhodesmill.org/skyfield/positions.html) · [Planetary magnitude models](https://arxiv.org/abs/1808.01973) |

The local Apophis binary has SHA-256 `03cb455a0752e7c6d22604287cf0ed5efe9a32d2aa6a31d0a4a40742d633aae8`. The archive builder verifies it before computing states. Each raw kernel segment is checked for target, center and reference frame. [Source binary](https://github.com/ben-cassese/jorbit/blob/main/paper/data/sb-99942-220.bsp)

## Refreshing the local cache

Run `python -m app.refresh --start YYYY-MM-DD --days N` from the backend environment. Set `JPL_CONTACT_EMAIL` to an actual contact address in the launching shell. `.env.example` lists the variables. The CLI does not automatically read dotenv files. The output defaults to `data/cache/snapshot.json`. Set `ORBITAL_SNAPSHOT` if the service and CLI should use another local file.

One refresh accepts 1–730 days. Providers are contacted sequentially. The CLI issues three-attempt bounded retries for transient faults, respects backoff, checks signatures, and rejects changed versions and incomplete epoch grids. It fetches four curated small-body records, planetary and small-body geometric vectors, up to 100 CAD records per target for Earth and Moon, and a Sentry summary. The cached provenance includes the vector request settings and window. [JPL fair-use policy](https://ssd-api.jpl.nasa.gov/doc/index.php) · [Horizons API](https://ssd-api.jpl.nasa.gov/doc/horizons.html) · [SBDB API](https://ssd-api.jpl.nasa.gov/doc/sbdb.html)

The live vector configuration uses the solar-system barycenter, geometric correction NONE, ICRF with the J2000 ecliptic reference plane, KM-S, TDB, six-hour steps and CSV vector table 2. The code checks the returned header and epochs. CAD columns are looked up by field name. SBDB diameter and taxonomy are optional. A failed refresh keeps the whole last good snapshot and writes a failure marker. The local service also marks a cache older than seven days stale. Published offline examples retain their archive label at every playback date.

The optional refresh does not rebuild the dedicated observer window or the dense Apophis archive. Freshly ingested vectors keep the cadence reported by the cache. All automated ingestion tests use local fixtures.

## Local endpoints

| GET endpoint | Response |
| --- | --- |
| `/api/health` | Process status, selected cache, stale flag |
| `/api/snapshot` | Metadata and coverage. Add `?full=true` to read the full versioned snapshot. |
| `/api/bodies?kind=Planet&q=earth`, `/api/bodies/earth` | Filtered catalog or individual properties |
| `/api/ephemerides?ids=earth,moon&start=JD&end=JD` | Samples bracketing the requested interval and any applicable refined segments |
| `/api/encounters?target=earth&start=JD&end=JD` | Windowed CAD records |
| `/api/impact-risks` | Sentry data and source status |

The ephemeris and encounter endpoints reject reversed or out-of-coverage windows. An empty successful response, an unavailable provider, and a historical example have different meanings. The UI preserves those distinctions.
