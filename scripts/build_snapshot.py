"""Rebuild the offline archive from the bundled source tables and local JPL DE421 kernel."""

from datetime import date
from importlib.resources import files
import json
import hashlib
from pathlib import Path
import sys
import numpy as np
from jplephem.spk import SPK
from observer_samples import observer_window

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "backend"))
from app.providers import cad, sentry  # noqa: E402

AU, DAY, GM = 149597870.7, 86400, 132712440041.27942


def jd(d):
    return (date.fromisoformat(d) - date(1970, 1, 1)).days + 2440587.5


START, END = jd("2028-06-01"), jd("2030-06-01")
grid = np.arange(START, END + 0.125, 0.25)
inputs = ROOT / "data"


def read(name):
    return json.loads((inputs / name).read_text())


# JPL element tables, numbered asteroid examples at MJD 55400 TDB, solar ecliptic J2000.
elements = {
    "ceres": [2.7653485, 0.07913825, 10.58682, 72.58981, 80.39320, 113.4104434],
    "pallas": [2.7721532, 0.23099956, 34.84090, 310.15094, 173.12950, 96.1482660],
    "juno": [2.6700912, 0.25498122, 12.98211, 248.10807, 169.91138, 32.0960832],
}


def small_state(el, t):
    a, e, i, w, node, m = el
    i, w, node, m = np.deg2rad([i, w, node, m])
    rate = np.sqrt(GM / (a * AU) ** 3)
    mean = (m + rate * (t - 2455400.5) * DAY) % (2 * np.pi)
    E = mean.copy()
    for _ in range(10):
        E -= (E - e * np.sin(E) - mean) / (1 - e * np.cos(E))
    p = [
        np.cos(node) * np.cos(w) - np.sin(node) * np.sin(w) * np.cos(i),
        np.sin(node) * np.cos(w) + np.cos(node) * np.sin(w) * np.cos(i),
        np.sin(w) * np.sin(i),
    ]
    q = [
        -np.cos(node) * np.sin(w) - np.sin(node) * np.cos(w) * np.cos(i),
        -np.sin(node) * np.sin(w) + np.cos(node) * np.cos(w) * np.cos(i),
        np.cos(w) * np.sin(i),
    ]
    basis = np.array([p, q]).T * a * AU
    r = basis @ [np.cos(E) - e, np.sqrt(1 - e * e) * np.sin(E)]
    v = (
        basis
        @ [-np.sin(E), np.sqrt(1 - e * e) * np.cos(E)]
        * rate
        / (1 - e * np.cos(E))
    )
    return np.vstack((r, v))


def major(kernel, spk, t):
    parent = spk // 100 if spk > 100 else spk
    r, v = kernel[0, parent].compute_and_differentiate(t)
    if (parent, spk) in kernel.pairs:
        dr, dv = kernel[parent, spk].compute_and_differentiate(t)
        r, v = r + dr, v + dv
    return ecliptic(r, v)


def ecliptic(r, v):
    eps = np.deg2rad(84381.448 / 3600)
    rot = [[1, 0, 0], [0, np.cos(eps), np.sin(eps)], [0, -np.sin(eps), np.cos(eps)]]
    return np.vstack((rot @ r, rot @ (v / DAY)))


def apophis(kernel, t):
    path = inputs / "sb-99942-220.bsp"
    if (
        hashlib.sha256(path.read_bytes()).hexdigest()
        != "03cb455a0752e7c6d22604287cf0ed5efe9a32d2aa6a31d0a4a40742d633aae8"
    ):
        raise ValueError("Unexpected Apophis source kernel")
    values = np.full((6, len(t)), np.nan)
    with SPK.open(str(path)) as asteroid:
        for seg in asteroid.segments:
            assert (seg.center, seg.target, seg.frame) == (10, 2099942, 1)
            inside = (t >= seg.start_jd) & (t <= seg.end_jd)
            if inside.any():
                values[:, inside] = ecliptic(*seg.compute_and_differentiate(t[inside]))
    if not np.all(np.isfinite(values)):
        raise ValueError("Missing Apophis ephemeris interval")
    return values + major(kernel, 10, t)


def rounded(states):
    return np.vstack((states[:3].round(3), states[3:].round(9))).T.tolist()


def build():
    out = ROOT / "frontend/public/data"
    out.mkdir(parents=True, exist_ok=True)
    bodies = read("catalogue.json")
    path = files("skyfield_data").joinpath("data/de421.bsp")
    with SPK.open(str(path)) as kernel:
        sun = major(kernel, 10, grid)
        for b in bodies:
            if b["id"] == "apophis":
                b["samples"] = rounded(apophis(kernel, grid))
                begin = jd("2029-04-11")
                local = begin + np.arange(4 * 288 + 1) / 288
                b["detailTrack"] = dict(
                    startJd=begin,
                    stepDays=1 / 288,
                    samples=rounded(apophis(kernel, local)),
                )
                b["ephemeris"] = "JPL Apophis solution 220"
                continue
            minor = b["id"] in elements
            states = (
                small_state(elements[b["id"]], grid) + sun
                if minor
                else major(kernel, int(b["designation"]), grid)
            )
            b["ephemeris"] = (
                "Approximate · JPL elements"
                if minor
                else "JPL DE421 · system barycenter"
                if b["id"] in ["jupiter", "saturn", "uranus", "neptune"]
                else "JPL DE421"
            )
            b["samples"] = rounded(states)
        held = START + 0.137
        evidence = {
            name: major(kernel, spk, np.array([held]))[:, 0].tolist()
            for name, spk in [("earth", 399), ("moon", 301), ("mercury", 199)]
        }
        (inputs / "de421-holdout.json").write_text(
            json.dumps(dict(jd=held, states=evidence), indent=2) + "\n"
        )
    snapshot = dict(
        schema=1,
        label="DE421 archive",
        startJd=START,
        endJd=END,
        epochJd=START + 24,
        stepDays=0.25,
        assembledAt="2026-12-07",
        fetchedAt=None,
        frame="SSB_ECLIPJ2000",
        status="archive",
        bodies=bodies,
        observer=observer_window(path, START + 24),
        encounters=cad(read("cad-example.json")),
        risks=sentry(read("sentry-example.json")),
        riskStatus="Published examples",
        provenance={
            "ephemerides": "JPL DE421 + two-body asteroid elements",
            "cad": "Published CAD examples, v1.5",
            "sentry": "Published Sentry examples, v2.0",
            "apophis": "JPL solution 220 (2024-06-25); five-minute samples near encounter",
            "time": "TDB",
            "units": "km, km/s",
        },
    )
    (out / "snapshot.json").write_text(
        json.dumps(snapshot, separators=(",", ":"), allow_nan=False), encoding="utf-8"
    )


if __name__ == "__main__":
    build()
