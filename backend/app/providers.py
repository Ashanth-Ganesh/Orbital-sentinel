"""Normalize versioned responses. No network access in this module."""

import csv
import math
import re
from io import StringIO

AU = 149_597_870.7
SIGNATURES = {
    "cad": ("NASA/JPL SBDB Close Approach Data API", "1.5"),
    "sentry": ("NASA/JPL Sentry Data API", "2.0"),
    "sbdb": ("NASA/JPL Small-Body Database (SBDB) API", "1.3"),
    "horizons": ("NASA/JPL Horizons API", "1.3"),
}


def verify(raw, service):
    sig = raw.get("signature", {})
    if (sig.get("source"), sig.get("version")) != SIGNATURES[service] or raw.get("error"):
        raise ValueError(f"Unexpected {service} version, source or upstream error")


def number(value):
    if value is None or value == "":
        return None
    x = float(value)
    if not math.isfinite(x):
        raise ValueError("Nonfinite source field")
    return x


def cad(raw, target="earth"):
    verify(raw, "cad")
    result = []
    if int(raw["count"]) != len(raw.get("data", [])):
        raise ValueError("Incomplete CAD page")
    for row in raw.get("data", []):
        record = dict(zip(raw["fields"], row, strict=True))

        def km(key):
            value = number(record.get(key))
            return None if value is None else value * AU

        result.append(
            dict(
                id=f"{target}-{record['des']}-{record['jd']}",
                target=target,
                designation=record["des"],
                name=(record.get("fullname") or record["des"]).strip(),
                jd=float(record["jd"]),
                distanceKm=km("dist"),
                minKm=km("dist_min"),
                maxKm=km("dist_max"),
                speed=number(record.get("v_rel")),
                timeUncertainty=record.get("t_sigma_f"),
                orbitId=record.get("orbit_id"),
                diameterKm=number(record.get("diameter")),
            )
        )
    return result


def sentry(raw):
    verify(raw, "sentry")
    if int(raw["count"]) != len(raw.get("data", [])):
        raise ValueError("Incomplete Sentry summary")
    result = []
    for row in raw.get("data", []):
        p = number(row["ip"])
        if p is None or not 0 <= p <= 1:
            raise ValueError("Invalid cumulative probability")
        result.append(
            dict(
                designation=row["des"],
                probability=p,
                years=row["range"],
                solutions=int(row["n_imp"]),
                torino=number(row.get("ts_max")),
                lastObservation=row.get("last_obs"),
            )
        )
    return result


def sbdb(raw, designation):
    verify(raw, "sbdb")
    if raw["object"]["des"] != designation:
        raise ValueError("SBDB object mismatch")
    fields = {p["name"]: p for p in raw.get("phys_par", [])}
    diameter = fields.get("diameter", {})
    radius = number(diameter.get("value")) if diameter.get("units") == "km" else None
    return dict(
        radiusKm=None if radius is None else radius / 2,
        composition=(fields.get("spec_B") or fields.get("spec_T") or {}).get("value"),
    )


def horizons(raw, target, small=False):
    verify(raw, "horizons")
    header, sep, payload = raw["result"].partition("$$SOE")
    if not sep or "$$EOE" not in payload:
        raise ValueError("Missing Horizons vector table")
    target_line = next((line for line in header.splitlines() if "Target body name:" in line), "")
    identity = rf"Target body name:\s*{re.escape(target)}\b" if small else rf"\({re.escape(target)}\)"
    if not re.search(identity, target_line):
        raise ValueError("Horizons target mismatch")
    checks = [
        r"Center body name:\s*Solar System Barycenter\s*\(0\)",
        r"Output units\s*:\s*KM-S",
        r"Reference frame\s*:\s*Ecliptic of J2000",
        r"Output type\s*:\s*GEOMETRIC",
        r"JDTDB",
    ]
    if any(not re.search(check, header, re.I) for check in checks):
        raise ValueError("Unexpected center, time scale, frame, units or vector correction")
    rows = []
    for row in csv.reader(StringIO(payload.split("$$EOE")[0].strip())):
        if len(row) < 8:
            raise ValueError("Incomplete vector row")
        rows.append([number(row[0]), *[number(v.strip()) for v in row[2:8]]])
    if not rows or any(any(x is None for x in row) for row in rows):
        raise ValueError("Missing vector values")
    return rows
