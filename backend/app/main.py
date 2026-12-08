from math import ceil, floor, isfinite
from fastapi import FastAPI, HTTPException, Query
from .cache import cache

app = FastAPI(title="Orbital Sentinel", version="1.0.0")


def window(s, start, end, coverage=True):
    lo = s.startJd if start is None else start
    hi = s.endJd if end is None else end
    if not (isfinite(lo) and isfinite(hi) and lo <= hi) or (coverage and (lo < s.startJd or hi > s.endJd)):
        raise HTTPException(422, "Invalid window or time outside cache coverage")
    return lo, hi


@app.get("/api/health")
def health():
    s, stale = cache.read()
    return {"status": "ok", "cache": s.label, "stale": stale}


@app.get("/api/snapshot")
def snapshot(full: bool = False):
    s, stale = cache.read()
    data = s.model_dump(
        by_alias=True, exclude=set() if full else {"bodies", "encounters", "risks", "observer"}
    )
    return {**data, "stale": stale}


@app.get("/api/bodies")
def bodies(kind: str = "", q: str = ""):
    s, _ = cache.read()
    return [
        b.model_dump(exclude={"samples", "detailTrack"})
        for b in s.bodies
        if (not kind or b.kind.casefold() == kind.casefold())
        and q.casefold() in (b.name + " " + b.designation).casefold()
    ]


@app.get("/api/bodies/{body_id}")
def body(body_id: str):
    s, _ = cache.read()
    for b in s.bodies:
        if b.id == body_id:
            return b.model_dump(exclude={"samples", "detailTrack"})
    raise HTTPException(404, "Unknown catalogue ID")


@app.get("/api/ephemerides")
def ephemerides(ids: str = Query(max_length=256), start: float = Query(), end: float = Query()):
    s, _ = cache.read()
    lo, hi = window(s, start, end)
    wanted = set(ids.split(","))
    if len(wanted) > 16 or not wanted <= {b.id for b in s.bodies}:
        raise HTTPException(422, "Unknown or excessive object selection")
    i = floor((lo - s.startJd) / s.stepDays)
    j = ceil((hi - s.startJd) / s.stepDays)
    refinements = {}
    for b in s.bodies:
        track = b.detailTrack
        if b.id not in wanted or not track:
            continue
        first = max(0, floor((lo - track.startJd) / track.stepDays))
        last = min(len(track.samples) - 1, ceil((hi - track.startJd) / track.stepDays))
        if first <= last:
            refinements[b.id] = dict(
                startJd=track.startJd + first * track.stepDays,
                stepDays=track.stepDays,
                samples=track.samples[first : last + 1],
            )
    return {
        "startJd": s.startJd + i * s.stepDays,
        "stepDays": s.stepDays,
        "frame": s.frame,
        "samples": {b.id: b.samples[i : j + 1] for b in s.bodies if b.id in wanted},
        "refinements": refinements,
    }


@app.get("/api/encounters")
def encounters(target: str = "", start: float | None = None, end: float | None = None):
    s, _ = cache.read()
    lo, hi = window(s, start, end)
    if target not in ("", "earth", "moon"):
        raise HTTPException(422, "Unsupported target")
    return [e for e in s.encounters if lo <= e.jd <= hi and (not target or target == e.target)]


@app.get("/api/impact-risks")
def risks():
    s, stale = cache.read()
    return {"records": s.risks, "sourceStatus": s.riskStatus, "stale": stale, "fetchedAt": s.fetchedAt}
