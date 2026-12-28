import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { worldId, worldNeighbors } from '@myaiworld/protocol'
import { replayTerrain6 } from '../src/index.js'

const id = (x: number, z = 0) => worldId(127 + x, -129 + z)
const draws = (keys: number[], seed = 0) =>
  new Map(
    keys.map((k) => [
      k,
      new Uint8Array(
        createHash('sha256')
          .update(String(seed) + '/' + k)
          .digest(),
      ),
    ]),
  )
const origin = draws([-1, 0, 1].flatMap((x) => [-1, 0, 1].map((z) => id(x, z))))
const stock = [5000, 2300] as const
const start = () => {
  const state = replayTerrain6([id(0)], stock)
  const initial = state.batch(origin, true)
  assert.equal(initial.size, 9)
  for (const { flow, drift, cornersDm, initial: stock, sale } of initial.values()) {
    assert.ok(cornersDm.every((h) => h >= 24 && h <= 30))
    assert.ok(stock[0]! >= 4 && stock[1]! >= 1 && sale)
    assert.equal(flow.kind, 0)
    assert.deepEqual(drift, [0, 0, 0, 0])
  }
  return state
}
test('surface 6 rejects malformed batches atomically and keeps clicked order out of terrain', () => {
  const a = start(),
    b = start()
  const line = Array.from({ length: 20 }, (_, i) => id(2 + i))
  const invalid = draws(line)
  invalid.set(line.at(-1)!, new Uint8Array(1))
  assert.throws(() => a.batch(invalid), /INPUT/)
  assert.throws(() => a.batch(draws([id(2), id(4)])), /ANCHOR/)
  assert.throws(() => a.batch(draws([id(0)])), /INPUT/)
  assert.throws(() => a.batch(draws(Array.from({ length: 65 }, (_, i) => id(i + 2)))), /CAPACITY/)
  assert.deepEqual(a.remaining(), b.remaining())
  const first = a.batch(draws(line))
  assert.deepEqual(first, b.batch(draws(line.reverse())))
  first.get(id(2))!.cornersDm[0] = 999
  assert.deepEqual(a.batch(draws([id(2, 1)])), b.batch(draws([id(2, 1)])))
})
test('shared corners, downhill outlets and conserved stocks over full batches', () => {
  const state = replayTerrain6([id(0)], stock)
  const all = state.batch(origin, true)
  for (let batch = 0; batch < 8; batch++) {
    const input = draws(
      Array.from({ length: 64 }, (_, i) => id(2 + (i % 8), batch * 8 + Math.floor(i / 8))),
    )
    for (const [k, r] of input) if (k % 7 === 0) r[12] = 0
    for (const [key, p] of state.batch(input)) all.set(key, p)
  }
  let rivers = 0
  for (const [k, p] of all)
    worldNeighbors(k).forEach((j, d) => {
      const q = all.get(j)
      if (!q) return
      const mask = 1 << (d >> 1)
      for (let i = 0; i < 4; i++)
        if (Number(!!(i & mask)) === (d & 1)) {
          assert.equal(p.cornersDm[i], q.cornersDm[i ^ mask])
          assert.equal(p.drift[i], q.drift[i ^ mask])
        }
      assert.equal((p.ports >> d) & 1, (q.ports >> (d ^ 1)) & 1)
      if (p.flow.outlet?.side === d) {
        rivers++
        const level = p.flow.outlet.levelDm
        assert(level >= 0 && level < p.flow.levelDm!)
        assert(q.flow.levelDm === null || q.flow.levelDm <= level)
      }
    })
  assert(rivers > 0)
  for (let i = 0; i < 2; i++)
    assert.equal(
      [...all.values()].reduce((n, p) => n + p.initial[i]!, state.remaining()[i]!),
      stock[i],
    )
})
test('future draws can change land class at one frontier with fixed history', () => {
  const kinds = new Set()
  for (const byte of [0, 85, 127, 255]) {
    const a = start()
    kinds.add(a.batch(new Map([[id(2), new Uint8Array(32).fill(byte)]])).get(id(2))!.terrain)
  }
  assert(kinds.size >= 3)
})
