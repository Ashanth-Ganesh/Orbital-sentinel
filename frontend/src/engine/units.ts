export const AU = 149_597_870.7
export const DAY = 86_400
export const LD = 384_400
export const mpsToKmps = (value: number) => value / 1000
export function calendar(jd: number) {
  return new Date(Math.round((jd - 2440587.5) * DAY * 1000)).toISOString().slice(0, 19)
}
export function asJD(calendarTDB: string) {
  return Date.parse(calendarTDB + 'Z') / (DAY * 1000) + 2440587.5
}
