"""Run deliberately with python -m app.refresh. Never called by the browser or API."""

import argparse
from datetime import date, datetime, timedelta, timezone
import json
import os
import re
import time
import httpx
from . import providers
from .cache import ROOT, atomic_write, location
from .models import Snapshot

HOST = "https://ssd-api.jpl.nasa.gov/"


def request(client, service, params):
    for attempt in range(3):
        try:
            response = client.get(HOST + service + ".api", params=params)
            if response.status_code in (429, 500, 502, 503, 504) and attempt < 2:
                delay = response.headers.get("retry-after", "")
                if delay and (not delay.isdigit() or int(delay) > 120):
                    raise ValueError("Service requested a later refresh")
                time.sleep(max(2**attempt, int(delay or 0)))
                continue
            response.raise_for_status()
            return response.json()
        except httpx.TransportError:
            if attempt == 2:
                raise
            time.sleep(2**attempt)
    raise RuntimeError("Retry limit reached")


def build(client, start, days):
    if not 1 <= days <= 730:
        raise ValueError("Choose 1 to 730 days")
    end = start + timedelta(days=days)
    jd = (start - date(1970, 1, 1)).days + 2440587.5
    params = dict(
        EPHEM_TYPE="VECTORS",
        CENTER="'500@0'",
        REF_SYSTEM="ICRF",
        REF_PLANE="ECLIPTIC",
        VEC_CORR="NONE",
        OUT_UNITS="KM-S",
        VEC_TABLE="2",
        CSV_FORMAT="YES",
        TIME_TYPE="TDB",
        STEP_SIZE="'6 h'",
        START_TIME=start.isoformat(),
        STOP_TIME=end.isoformat(),
        format="json",
    )
    catalogue = json.loads((ROOT / "data/catalogue.json").read_text())
    for b in catalogue:
        des = b["designation"]
        minor = b["kind"] in ("Asteroid", "Dwarf planet")
        if minor:
            b.update(providers.sbdb(request(client, "sbdb", {"des": des, "phys-par": "1"}), des))
        rows = providers.horizons(
            request(client, "horizons", {**params, "COMMAND": f"'{des}{';' if minor else ''}'"}), des, minor
        )
        if len(rows) != days * 4 + 1 or any(
            abs(row[0] - (jd + i * 0.25)) > 1e-8 for i, row in enumerate(rows)
        ):
            raise ValueError("Incomplete or shifted Horizons grid")
        b.update(ephemeris="JPL Horizons", samples=[r[1:] for r in rows])
    events = []
    for target in ["Earth", "Moon"]:
        raw = request(
            client,
            "cad",
            {
                "body": target,
                "date-min": start.isoformat(),
                "date-max": end.isoformat(),
                "limit": 100,
                "sort": "date",
                "fullname": "true",
                "diameter": "true",
            },
        )
        events.extend(providers.cad(raw, target.lower()))
    risk = providers.sentry(request(client, "sentry", {}))
    now = datetime.now(timezone.utc).isoformat()
    return Snapshot.model_validate(
        dict(
            schema=1,
            label="JPL cached snapshot",
            startJd=jd,
            endJd=jd + days,
            stepDays=0.25,
            epochJd=jd,
            assembledAt=now[:10],
            fetchedAt=now,
            frame="SSB_ECLIPJ2000",
            status="cached",
            bodies=catalogue,
            encounters=sorted(events, key=lambda e: e["jd"]),
            risks=risk,
            riskStatus="Cached summary",
            provenance={
                "ephemerides": "JPL Horizons 1.3",
                "cad": "CAD 1.5; first 100 Earth and Moon approaches each",
                "sentry": "Sentry 2.0 summary",
                "smallBodies": "SBDB 1.3",
                "time": "TDB",
                "units": "km, km/s",
                "vectorRequest": json.dumps(params),
                "cadWindow": f"{start} to {end}",
            },
        )
    )


def refresh(start, days, client):
    path = location()
    try:
        snapshot = build(client, start, days)
        atomic_write(path, snapshot.model_dump(by_alias=True))
        path.with_suffix(".error.json").unlink(missing_ok=True)
    except Exception as exc:
        atomic_write(
            path.with_suffix(".error.json"),
            {"failedAt": datetime.now(timezone.utc).isoformat(), "errorType": type(exc).__name__},
        )
        raise


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--start", type=date.fromisoformat, required=True)
    parser.add_argument("--days", type=int, default=30)
    args = parser.parse_args()
    contact = os.getenv("JPL_CONTACT_EMAIL", "").strip()
    if not re.fullmatch(r"[^@\s<>]+@[^@\s<>]+\.[^@\s<>]+", contact) or contact.lower().endswith(
        (".invalid", "@example.com", "@example.org", "@example.net")
    ):
        parser.error("Set JPL_CONTACT_EMAIL to your real contact email before requesting JPL data")
    with httpx.Client(
        headers={"User-Agent": f"OrbitalSentinel/1.0 (contact: {contact})"},
        timeout=min(120, max(5, float(os.getenv("JPL_TIMEOUT_SECONDS", "40")))),
    ) as client:
        refresh(args.start, args.days, client)
    print("Updated", location())


if __name__ == "__main__":
    main()
