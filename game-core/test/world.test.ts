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

test('live frontier stops at the national border, includes public land, and hides pending results', async () => {
  const { landMap } = await import('../src/index.js')
  const state = {
    country: 'aurora',
    owner: 'wallet',
    width: 3,
    height: 3,
    round: 2,
    deadline: 100,
    block: 93,
    window: 12,
    batch: 4,
    fees: { privateCell: 10, publicCell: 2, symbol: 'TVARA' },
    unassigned: { wood: 20, ore: 5 },
    genesis: [{ x: 0, z: 0 }],
    plots: [
      { x: 1, z: 0, private: false, round: 1, elevation: -1, wood: 0, ore: 1, discoverer: 'other' },
    ],
    pending: [{ x: -1, z: 0 }],
  }
  const map = landMap(state)
  assert.deepEqual(map.explored, [
    { x: 0, z: 0 },
    { x: 1, z: 0 },
  ])
  assert.deepEqual(map.frontier.map(key).sort(), ['-1,0', '0,-1', '0,1', '1,-1', '1,1'])
})

test('holdings follow shared edges and preserve holes, public plots and foreign titles', async () => {
  const { holdings } = await import('../src/index.js')
  const plot = (x: number, z: number, discoverer = 'me', owned = true) => ({
    x,
    z,
    private: owned,
    discoverer,
    wood: 1,
    ore: 1,
    round: 1,
    elevation: 1,
  })
  const plots = [
    plot(0, 0),
    plot(1, 0),
    plot(0, 1),
    plot(1, 1, 'me', false),
    plot(2, 0, 'other'),
    plot(2, 1),
    plot(0, 0),
  ]
  const groups = holdings({ plots, owner: 'me' })
  assert.deepEqual(
    groups.map((group) => group.map(key)),
    [['0,0', '1,0', '0,1'], ['2,1']],
  )
  assert.deepEqual(holdings({ plots, owner: 'visitor' }), [])
  assert.equal(plots.length, 7)
})
