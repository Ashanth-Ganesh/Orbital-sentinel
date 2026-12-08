import type { Snapshot } from '../types'
export async function loadSnapshot(source: 'bundle' | 'api' = 'bundle'): Promise<Snapshot> {
  const url =
    source === 'api' ? '/api/snapshot?full=true' : import.meta.env.BASE_URL + 'data/snapshot.json'
  const response = await fetch(url, {
    signal: AbortSignal.timeout(20000),
  })
  if (!response.ok) throw new Error('Snapshot could not be loaded (' + response.status + ')')
  if (!response.headers.get('content-type')?.includes('json'))
    throw new Error(
      source === 'api'
        ? 'Local API cache unavailable. Start the API and use the Vite server.'
        : 'Expected a JSON ephemeris archive',
    )
  const data = (await response.json()) as Snapshot
  if (
    data.schema !== 1 ||
    data.frame !== 'SSB_ECLIPJ2000' ||
    !(data.stepDays > 0) ||
    !(data.endJd > data.startJd) ||
    !['sun', 'earth', 'moon'].every((id) => data.bodies?.some((b) => b.id === id)) ||
    !Array.isArray(data.encounters) ||
    !Array.isArray(data.risks) ||
    data.bodies.some(
      (b) => b.samples?.length !== Math.round((data.endJd - data.startJd) / data.stepDays) + 1,
    )
  )
    throw new Error('Snapshot schema or coverage is incompatible')
  return data
}
