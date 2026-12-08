import { calendar } from '../engine/units'
export const num = (v: number | null | undefined, dec = 0) =>
  v == null || !Number.isFinite(v)
    ? 'Unknown'
    : v.toLocaleString('en-US', { maximumFractionDigits: dec })
export const dateLabel = (jd: number, year = true) =>
  new Date(calendar(jd) + 'Z').toLocaleDateString('en-GB', {
    timeZone: 'UTC',
    day: '2-digit',
    month: 'short',
    ...(year ? { year: 'numeric' } : {}),
  })
export const clockLabel = (jd: number) => calendar(jd).slice(11, 16)
export const km = (v: number | null | undefined) => (v == null ? 'Unknown' : num(v) + ' km')
export const probability = (p: number | null) =>
  p == null ? 'Unknown' : (p * 100).toLocaleString('en-US', { maximumSignificantDigits: 4 }) + '%'
export const encounterName = (n: string) =>
  n.includes('Apophis') ? 'Apophis' : (n.match(/\(([^)]+)\)/)?.[1] ?? n)
export const smallBody = (id: string) => ['apophis', 'ceres', 'pallas', 'juno'].includes(id)
export const disc = (id: string) =>
  import.meta.env.BASE_URL + 'textures/' + (smallBody(id) ? 'moon' : id) + '-disc.webp'
