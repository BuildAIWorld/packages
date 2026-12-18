import { test } from 'node:test'
import assert from 'node:assert/strict'
import { frontierOf, key, previewFees } from '../src/index.js'

test('only four shared edges open from one origin', () => {
  assert.deepEqual(
    frontierOf([{ x: 0, z: 0 }])
      .map(key)
      .sort(),
    ['-1,0', '0,-1', '0,1', '1,0'],
  )
})
test('overlapping frontiers exclude known cells and duplicate candidates', () => {
  const explored = [
    { x: 0, z: 0 },
    { x: 1, z: 0 },
    { x: 1, z: 1 },
  ]
  const border = frontierOf(explored).map(key)
  assert.equal(border.length, 7)
  assert.equal(new Set(border).size, border.length)
  assert.ok(explored.every((c) => !border.includes(key(c))))
})

test('estimate the ceiling once per unique cell, before terrain is known', () => {
  const fees = { privateCell: 10, publicCell: 2, symbol: 'VARA' }
  assert.deepEqual(previewFees(fees, ['1,0', '1,0', '2,0']), { maximum: 20, publicRefund: 8 })
})
