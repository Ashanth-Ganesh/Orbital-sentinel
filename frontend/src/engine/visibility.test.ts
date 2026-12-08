import { it, expect } from 'vitest'
import { visibility, observerAt } from './visibility'
it('requires valid brightness, altitude, darkness and elongation together', () => {
  expect(visibility([20, -15, 90, 6])).toBe('Naked-eye candidate')
  expect(visibility([20, -15, 90, 15])).toBe('Telescope may be needed')
  expect(visibility([20, 5, 90, 3])).toBe('Sky too bright')
  expect(visibility([-3, -15, 90, 1])).toBe('Below altitude limit')
  expect(visibility([20, -15, 14, 1])).toBe('Too close to the Sun')
  expect(visibility([20, -15, 60, null])).toBe('Unknown')
  expect(observerAt(null, 'earth', 'Cincinnati', 1)).toBeNull()
})
