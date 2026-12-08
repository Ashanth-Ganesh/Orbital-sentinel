# Asset credits

The local textures are derived from the **Solar System Scope texture collection**, created by Solar System Scope / INOVE and distributed under Creative Commons Attribution 4.0 International. The publisher credits NASA imagery and elevation data and describes color adjustments and filled gaps. [Original collection](https://www.solarsystemscope.com/textures/) · [CC BY 4.0 license](https://creativecommons.org/licenses/by/4.0/)

| Local asset | Original Solar System Scope download |
| --- | --- |
| Sun and Moon | `2k_sun.jpg`, `2k_moon.jpg` |
| Mercury, Venus, Mars | `2k_mercury.jpg`, `2k_venus_atmosphere.jpg`, `2k_mars.jpg` |
| Earth day, night, clouds | `2k_earth_daymap.jpg`, `2k_earth_nightmap.jpg`, `2k_earth_clouds.jpg` |
| Outer planets and Saturn rings | `2k_jupiter.jpg`, `2k_saturn.jpg`, `2k_saturn_ring_alpha.png`, `2k_uranus.jpg`, `2k_neptune.jpg` |
| Sky backdrop | `2k_stars_milky_way.jpg` |

The development repository’s `scripts/prepare_assets.py` downloads from the collection’s `textures/download/` directory. It re-encodes maps as WebP, creates 512-pixel overview copies, and projects lit portraits with transparent backgrounds. The Earth portrait combines day, night and cloud layers. The viewport rotates and grades the sky backdrop. The small-body surfaces reuse lunar imagery on irregular illustrative meshes. Saturn’s ring alpha is retained.

The orbital mark, interface composition, procedural corona and seeded belt were created for this application. The three supplied concept images guided the visual design. The six demonstration screenshots were captured from the running app.

Inter and IBM Plex Mono are bundled locally through Fontsource under the SIL Open Font License. Interface icons come from Lucide, whose distribution includes ISC and inherited Feather notices. The offline app includes the installed runtime packages’ license notices. [Inter](https://rsms.me/inter/) · [IBM Plex](https://github.com/IBM/plex) · [Lucide license](https://lucide.dev/license) · [Bundled notices](../frontend/public/third-party-notices.txt)

Astronomical inputs and the JPL Apophis binary are credited separately in [Data sources](DATA_SOURCES.md).
