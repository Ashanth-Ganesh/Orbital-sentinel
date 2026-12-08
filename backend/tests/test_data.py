from datetime import date
import json
import httpx
import pytest
from fastapi.testclient import TestClient
from app import providers
from app.cache import ROOT, ARCHIVE, Cache
from app.main import app
from app.refresh import build, refresh, request


def fixture(name):
    return json.loads((ROOT / "data" / (name + "-example.json")).read_text())


def test_cad_reordered_and_missing():
    raw = fixture("cad")
    raw["fields"].reverse()
    for row in raw["data"]:
        row.reverse()
    events = providers.cad(raw)
    assert events[1]["distanceKm"] == pytest.approx(38012.68, rel=0.001)
    assert events[2]["diameterKm"] is None
    assert events[0]["minKm"] < events[0]["distanceKm"] < events[0]["maxKm"]


def test_sentry_fraction_and_empty():
    raw = fixture("sentry")
    assert providers.sentry(raw)[0]["probability"] == 8.89646e-7
    assert providers.sentry({**raw, "count": 0, "data": []}) == []
    raw["signature"]["version"] = "2.1"
    with pytest.raises(ValueError):
        providers.sentry(raw)


def test_sbdb_unknown_and_identity():
    src, ver = providers.SIGNATURES["sbdb"]
    raw = {"signature": {"source": src, "version": ver}, "object": {"des": "1"}}
    assert providers.sbdb(raw, "1") == dict(radiusKm=None, composition=None)
    with pytest.raises(ValueError):
        providers.sbdb(raw, "2")


def test_horizons_checks_units_center_grid_and_identity():
    src, ver = providers.SIGNATURES["horizons"]
    text = "Target body name: Earth (399)\nCenter body name: Solar System Barycenter (0)\nOutput units : KM-S\nReference frame : Ecliptic of J2000.0\nOutput type : GEOMETRIC cartesian states\nJDTDB\n$$SOE\n2460000.5,TDB date,1,2,3,4,5,6,\n$$EOE"
    raw = {"signature": {"source": src, "version": ver}, "result": text}
    assert providers.horizons(raw, "399")[0][1:] == [1, 2, 3, 4, 5, 6]
    for old, new in [
        ("KM-S", "AU-D"),
        ("Earth (399)", "Mars (499)"),
        ("Barycenter (0)", "Barycenter (3)"),
        ("JDTDB", "JDUT"),
    ]:
        with pytest.raises(ValueError):
            providers.horizons({**raw, "result": text.replace(old, new)}, "399")


def test_failed_refresh_preserves_bytes(tmp_path, monkeypatch):
    dest = tmp_path / "cache.json"
    dest.write_bytes(ARCHIVE.read_bytes())
    before = dest.read_bytes()
    monkeypatch.setenv("ORBITAL_SNAPSHOT", str(dest))
    with httpx.Client(transport=httpx.MockTransport(lambda req: httpx.Response(400))) as client:
        with pytest.raises(httpx.HTTPStatusError):
            refresh(date(2028, 6, 1), 1, client)
    assert dest.read_bytes() == before
    assert Cache().read()[1]


def test_retry_is_bounded(monkeypatch):
    calls = []
    monkeypatch.setattr("time.sleep", lambda s: None)

    def handler(req):
        calls.append(req)
        return httpx.Response(503)

    with httpx.Client(transport=httpx.MockTransport(handler)) as client, pytest.raises(httpx.HTTPStatusError):
        request(client, "cad", {})
    assert len(calls) == 3


def test_serial_ingestion_accepts_a_complete_versioned_grid():
    history = []

    def upstream(req):
        service = req.url.path.split("/")[-1].split(".")[0]
        params = req.url.params
        history.append((service, dict(params)))
        src, ver = providers.SIGNATURES[service]
        payload = {"signature": {"source": src, "version": ver}}
        if service == "horizons":
            des = params["COMMAND"].strip("'")
            name = des[:-1] + " minor body" if des.endswith(";") else "Body (" + des + ")"
            head = f"Target body name: {name}\nCenter body name: Solar System Barycenter (0)\nOutput units : KM-S\nReference frame : Ecliptic of J2000.0\nOutput type : GEOMETRIC\nJDTDB\n"
            jd = (date(2028, 6, 1) - date(1970, 1, 1)).days + 2440587.5
            payload["result"] = (
                head
                + "$$SOE\n"
                + "\n".join(f"{jd + i * 0.25},A.D. date,1,2,3,4,5,6," for i in range(5))
                + "\n$$EOE"
            )
        elif service == "sbdb":
            payload["object"] = {"des": params["des"]}
        else:
            payload.update(count=0, data=[])
        return httpx.Response(200, json=payload)

    with httpx.Client(transport=httpx.MockTransport(upstream)) as c:
        result = build(c, date(2028, 6, 1), 1)
        with pytest.raises(ValueError):
            build(c, date(2028, 6, 1), 0)
    assert len(result.bodies) == 14 and result.status == "cached" and result.fetchedAt
    assert [p["body"] for k, p in history if k == "cad"] == ["Earth", "Moon"]
    assert all(p["CENTER"] == "'500@0'" for k, p in history if k == "horizons")


def test_local_endpoints(monkeypatch, tmp_path):
    monkeypatch.setenv("ORBITAL_SNAPSHOT", str(tmp_path / "absent.json"))
    c = TestClient(app)
    assert c.get("/api/health").json()["status"] == "ok"
    s = c.get("/api/snapshot").json()
    assert "bodies" not in s and s["fetchedAt"] is None
    assert c.get("/api/bodies?kind=planet&q=earth").json()[0]["id"] == "earth"
    assert c.get("/api/bodies/sun").json()["radiusKm"] > 600000
    assert c.get("/api/bodies/missing").status_code == 404
    lo = s["startJd"]
    path = f"/api/ephemerides?ids=earth,moon&start={lo + 0.1}&end={lo + 0.2}"
    assert len(c.get(path).json()["samples"]["moon"]) == 2
    assert c.get("/api/ephemerides?ids=sun&start=0&end=1").status_code == 422
    assert c.get("/api/encounters?start=3&end=1").status_code == 422
    assert c.get("/api/encounters?target=moon").json() == []
    assert len(c.get("/api/impact-risks").json()["records"]) == 3
