import type { ObserverWindow } from '../types'
export function visibility(row: (number | null)[] | undefined, minAltitude = 15) {
  if (!row || row.length !== 4 || row.some((x) => x === null || !Number.isFinite(x))) return 'Unknown'
  const [alt, sun, elong, mag] = row as number[]
  if (alt < minAltitude) return 'Below altitude limit'
  if (sun > -12) return 'Sky too bright'
  if (elong < 30) return 'Too close to the Sun'
  if (mag > 6) return 'Telescope may be needed'
  return 'Naked-eye candidate'
}
export function observerAt(
  data: ObserverWindow | null | undefined,
  id: string,
  site: string,
  jd: number,
) {
  if (!data || jd < data.startJd || jd > data.endJd) return null
  const i = Math.round((jd - data.startJd) / data.stepDays),
    row = data.sites[site]?.bodies[id]?.[i]
  return row ? { row, jd: data.startJd + i * data.stepDays } : null
}
