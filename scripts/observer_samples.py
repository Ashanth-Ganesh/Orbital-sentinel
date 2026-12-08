"""Prepare a one-week, hourly offline observer window from the already-local DE421 kernel."""

import numpy as np
from skyfield.api import load, load_file, wgs84
from skyfield.magnitudelib import planetary_magnitude


def observer_window(kernel_path, epoch):
    eph = load_file(str(kernel_path))
    times = load.timescale(builtin=True).tdb_jd(epoch + np.arange(7 * 24 + 1) / 24)
    targets = {
        "mercury": 199,
        "venus": 299,
        "mars": 499,
        "jupiter": 5,
        "saturn": 6,
        "uranus": 7,
        "neptune": 8,
    }
    sites = {}
    try:
        for name, lat, lon in [
            ("Cincinnati", 39.1031, -84.5120),
            ("Greenwich", 51.4779, 0.0),
        ]:
            observer = (eph["earth"] + wgs84.latlon(lat, lon)).at(times)
            sun = observer.observe(eph["sun"]).apparent()
            solar_alt = sun.altaz()[0].degrees
            records = {}
            for body, code in targets.items():
                astro = observer.observe(eph[code])
                apparent = astro.apparent()
                mag = planetary_magnitude(astro)
                alt = apparent.altaz()[0].degrees
                sep = apparent.separation_from(sun).degrees
                records[body] = [
                    [round(float(v), 3) if np.isfinite(v) else None for v in row]
                    for row in zip(alt, solar_alt, sep, mag, strict=True)
                ]
            sites[name] = dict(latitude=lat, longitude=lon, bodies=records)
    finally:
        eph.close()
    return dict(
        startJd=epoch,
        endJd=epoch + 7,
        stepDays=1 / 24,
        source="Skyfield 1.53 · DE421 · estimated V magnitude",
        sites=sites,
    )
