import { test } from 'node:test'
import assert from 'node:assert/strict'
import { encodeRoute, replayRoute, worldId as id } from '../src/index.js'

test('wire order, repeats and expansion boundary survive replay', () => {
  const a = id(127, 0),
    b = id(128, 0)
  const path = [a, b, a, id(127, -1), a, b]
  const { start, steps, packed } = encodeRoute(path)
  assert.deepEqual([...packed], [0xe1, 1])
  assert.deepEqual(replayRoute(start, steps, packed), path)
  assert.deepEqual(replayRoute(a, 0, new Uint8Array()), [a])
})
test('reject jumps, padding, truncated routes and out-of-world steps', () => {
  assert.throws(() => encodeRoute([]), /EMPTY_ROUTE/)
  assert.throws(() => encodeRoute([1048575, 1048576]), /NOT_ADJACENT/)
  assert.throws(() => replayRoute(0, 1, Uint8Array.of(4)), /ENCODING/)
  assert.throws(() => replayRoute(0, 5, Uint8Array.of(0)), /ENCODING/)
  assert.throws(() => replayRoute(id(-524288, 0), 1, Uint8Array.of(0)), /COORDINATE/)
})
