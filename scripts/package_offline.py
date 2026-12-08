"""Package and verify the local static build. Run from any directory after npm run build."""

from pathlib import Path
import zipfile

ROOT = Path(__file__).resolve().parents[1]
DIST = ROOT / "frontend/dist"
OUTPUT = ROOT / "release/Orbital-Sentinel-offline.zip"
README = """Orbital Sentinel offline demonstration

Extract this entire ZIP into one directory. Open a terminal inside that directory.
Windows:  py -m http.server 4173 --bind 127.0.0.1
macOS/Linux:  python3 -m http.server 4173 --bind 127.0.0.1
Open http://127.0.0.1:4173 in a current browser. Ctrl+C stops the server.

All runtime dependencies, textures, fonts and snapshot data are included.
See DATA_SOURCES.md for the astronomical archive and its coverage.
See ASSET_CREDITS.md and third-party-notices.txt for credits and license notices.
"""


def package():
    worker = list((DIST / "assets").glob("simulation.worker-*.js"))
    if not worker or not (DIST / "data/snapshot.json").exists():
        raise SystemExit("Build the frontend before packaging.")
    files = {
        p.relative_to(DIST).as_posix(): p.read_bytes()
        for p in sorted(DIST.rglob("*"))
        if p.is_file()
    }
    files["START_HERE.txt"] = README.encode()
    credits = (ROOT / "docs/ASSET_CREDITS.md").read_text(encoding="utf-8")
    files["ASSET_CREDITS.md"] = credits.replace(
        "../frontend/public/third-party-notices.txt", "third-party-notices.txt"
    ).encode()
    files["DATA_SOURCES.md"] = (ROOT / "docs/DATA_SOURCES.md").read_bytes()
    OUTPUT.parent.mkdir(exist_ok=True)
    with zipfile.ZipFile(OUTPUT, "w") as archive:
        for name, content in sorted(files.items()):
            info = zipfile.ZipInfo(name, (2026, 12, 7, 0, 0, 0))
            info.compress_type = zipfile.ZIP_DEFLATED
            archive.writestr(info, content)
    with zipfile.ZipFile(OUTPUT) as archive:
        assert archive.testzip() is None
        assert set(archive.namelist()) == set(files)
        assert all(archive.read(name) == data for name, data in files.items())
    print(
        f"Verified {len(files)} entries, {OUTPUT.stat().st_size:,} bytes: {OUTPUT.name}"
    )


if __name__ == "__main__":
    package()
