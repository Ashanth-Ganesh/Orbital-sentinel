import type { Vec } from '../types'
import { AU } from '../engine/units'
import { length, mul, toThree } from '../engine/vector'
export function display(p: Vec, physical: boolean): Vec {
  const r = length(p)
  return toThree(mul(p, physical ? 12 / AU : r ? (20 * Math.log1p((3.8 * r) / AU)) / r : 0))
}
