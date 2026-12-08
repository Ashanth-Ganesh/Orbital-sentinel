import { readFile, readdir, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
const lock = JSON.parse(await readFile('package-lock.json', 'utf8'))
const notices = [
  'Orbital Sentinel — third-party notices',
  'Planet imagery by Solar System Scope / INOVE is licensed CC BY 4.0. Local maps are resized and re-encoded. Thumbnails are shaded projections. https://www.solarsystemscope.com/textures/ · https://creativecommons.org/licenses/by/4.0/',
]
for (const [path, entry] of Object.entries(lock.packages)) {
  if (!path || entry.dev || entry.optional) continue
  const dir = resolve(path),
    files = await readdir(dir)
  const names = files.filter((n) => /^(licen[sc]e|copying|ofl)(\.|$)/i.test(n)).sort()
  const pkg = JSON.parse(await readFile(resolve(dir, 'package.json'), 'utf8'))
  const text = await Promise.all(names.map((n) => readFile(resolve(dir, n), 'utf8')))
  notices.push(
    pkg.name + ' ' + pkg.version + ' — ' + (pkg.license || 'See distribution') + '\n' + text.join('\n'),
  )
}
await writeFile('public/third-party-notices.txt', notices.join('\n\n').replace(/\r\n/g, '\n').trimEnd() + '\n')
