import json
import os
from datetime import datetime, timedelta, timezone
from pathlib import Path
from tempfile import NamedTemporaryFile
from threading import Lock
from .models import Snapshot

ROOT = Path(__file__).resolve().parents[2]
ARCHIVE = ROOT / "frontend/public/data/snapshot.json"
DEFAULT = ROOT / "data/cache/snapshot.json"


def location():
    return Path(os.environ.get("ORBITAL_SNAPSHOT") or DEFAULT)


def atomic_write(path, data):
    path.parent.mkdir(parents=True, exist_ok=True)
    name = None
    try:
        with NamedTemporaryFile("w", encoding="utf-8", dir=path.parent, delete=False) as f:
            name = f.name
            json.dump(data, f, separators=(",", ":"), ensure_ascii=False, allow_nan=False)
            f.flush()
            os.fsync(f.fileno())
        os.replace(name, path)
    finally:
        if name:
            Path(name).unlink(missing_ok=True)


class Cache:
    def __init__(self):
        self.key = None
        self.snapshot = None
        self.lock = Lock()

    def read(self):
        configured = location()
        path = configured if configured.exists() else ARCHIVE
        with self.lock:
            stale = configured.with_suffix(".error.json").exists()
            try:
                key = (path, path.stat().st_mtime_ns)
                if self.key != key:
                    self.snapshot = Snapshot.model_validate_json(path.read_bytes())
                    self.key = key
            except (OSError, ValueError):
                stale = True
                if self.snapshot is None:
                    self.snapshot = Snapshot.model_validate_json(ARCHIVE.read_bytes())
            if self.snapshot.fetchedAt:
                fetched = datetime.fromisoformat(self.snapshot.fetchedAt)
                stale = stale or datetime.now(timezone.utc) - fetched > timedelta(days=7)
            return self.snapshot, stale


cache = Cache()
