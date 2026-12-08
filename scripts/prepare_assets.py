"""Fetch the licensed maps once and create offline textures and catalogue portraits."""

from io import BytesIO
from pathlib import Path
from urllib.request import urlopen
import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "frontend/public/textures"
BASE = "https://www.solarsystemscope.com/textures/download/"
FILES = {
    "sun": "sun",
    "mercury": "mercury",
    "venus": "venus_atmosphere",
    "earth": "earth_daymap",
    "clouds": "earth_clouds",
    "night": "earth_nightmap",
    "moon": "moon",
    "mars": "mars",
    "jupiter": "jupiter",
    "saturn": "saturn",
    "uranus": "uranus",
    "neptune": "neptune",
    "sky": "stars_milky_way",
}


def fetch(name, remote):
    path = OUT / (name + ".webp")
    if not path.exists():
        with urlopen(BASE + remote, timeout=55) as response:
            im = Image.open(BytesIO(response.read())).convert("RGB")
            im.save(path, "WEBP", quality=91, method=4)
    return Image.open(path).convert("RGB")


def portrait(name, im):
    size = 384
    y, x = np.mgrid[0:size, 0:size] / (size - 1) * 2 - 1
    z = np.sqrt(np.maximum(0, 1 - x * x - y * y))
    lon = np.arctan2(x, z) + (0.40 if name == "earth" else 0.8)
    lat = np.arcsin(np.clip(-y, -1, 1))

    def globe(texture):
        w, h = texture.size
        return np.asarray(texture)[
            np.clip(((0.5 - lat / np.pi) * h).astype(int), 0, h - 1),
            (((0.5 + lon / (2 * np.pi)) * w).astype(int)) % w,
            :3,
        ].astype(float)

    rgb = globe(im)
    if name == "earth":
        cl = globe(Image.open(OUT / "clouds.webp"))[:, :, :1] / 255
        rgb = rgb * (1 - cl * 0.85) + 246 * cl * 0.85
    lighting = np.clip(-0.72 * x - 0.48 * y + 0.42 * z, 0, 1)
    rgb *= (0.12 + 0.98 * np.sqrt(lighting))[:, :, None] if name != "sun" else 1.18
    if name == "earth":
        rgb += (
            globe(Image.open(OUT / "night.webp"))
            * (1 - lighting[:, :, None]) ** 9
            * 0.48
        )
        rgb += (1 - z[:, :, None]) ** 3 * np.array([24, 65, 99])
    alpha = np.clip((1 - np.sqrt(x * x + y * y)) * size, 0, 1) * 255
    arr = np.dstack((np.clip(rgb, 0, 255), alpha)).astype("uint8")
    Image.fromarray(arr).save(OUT / (name + "-disc.webp"), lossless=False, quality=93)


if __name__ == "__main__":
    OUT.mkdir(parents=True, exist_ok=True)
    maps = {
        name: fetch(name, "2k_" + remote + ".jpg") for name, remote in FILES.items()
    }
    if not (OUT / "rings.webp").exists():
        with urlopen(BASE + "2k_saturn_ring_alpha.png", timeout=55) as response:
            Image.open(BytesIO(response.read())).convert("RGBA").save(
                OUT / "rings.webp", lossless=True
            )
    overview = OUT / "overview"
    overview.mkdir(exist_ok=True)
    for name, im in maps.items():
        if name != "sky":
            im.resize((512, 256), Image.Resampling.LANCZOS).save(
                overview / (name + ".webp"), quality=89
            )
    for name in (
        "sun",
        "mercury",
        "venus",
        "earth",
        "moon",
        "mars",
        "jupiter",
        "saturn",
        "uranus",
        "neptune",
    ):
        portrait(name, maps[name])
