import { describe, expect, test } from 'vitest'
import { fitWithin } from './imageSize'

describe('fitWithin', () => {
  test('shrinks the longest side to the limit and keeps the shape', () => {
    expect(fitWithin(4000, 3000)).toEqual({ width: 1600, height: 1200 })
    expect(fitWithin(1080, 1920)).toEqual({ width: 900, height: 1600 })
  })

  test('never enlarges small images', () => {
    expect(fitWithin(800, 600)).toEqual({ width: 800, height: 600 })
  })
})
