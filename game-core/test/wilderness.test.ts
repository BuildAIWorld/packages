import { test } from 'node:test'
import assert from 'node:assert/strict'
import { key, wildernessFrontier, titleState } from '../src/index.js'

test('even matrix excludes the first column of the following row', () => {
  const border = wildernessFrontier([{ x: 127, z: -128 }], 256)
  assert.deepEqual(border.map(key).sort(), ['126,-128', '127,-127'])
})
test('discovery and ownership are independent at the priority boundary', () => {
  const p = { sale: true, discoverer: 'alice', until: 200 }
  assert.equal(titleState(p, 199, 'alice'), 'priority')
  assert.equal(titleState(p, 199, 'bob'), 'reserved')
  assert.equal(titleState(p, 200, 'bob'), 'available')
  assert.equal(titleState({ ...p, owner: 'bob' }, 201, 'alice'), 'owned')
  assert.equal(titleState({ ...p, owner: 'bob' }, 201, 'bob'), 'mine')
  assert.equal(titleState({ ...p, sale: false }, 200), 'public')
  assert.equal(titleState({ sale: true, until: 0 }, 1), 'available')
})
