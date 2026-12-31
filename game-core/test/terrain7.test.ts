import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { worldId, worldNeighbors } from '@myaiworld/protocol'
import { replayTerrain7 } from '../src/index.js'

const id = (x: number, z = 0) => worldId(x, z)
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
  const state = replayTerrain7([id(0)], stock)
  const initial = state.batch(origin, true)
  assert.equal(initial.size, 9)
  const center = initial.get(id(0))!
  const r = origin.get(id(0))!
  const base = (((r[0]! + 256 * r[1]!) * 4801) >> 16) - 600
  assert.deepEqual(
    center.cornersDm,
    center.drift.map((v) => Math.max(-600, Math.min(4200, base + v))),
  )
  return state
}
test('surface 7 rejects malformed batches atomically and keeps clicked order out of terrain', () => {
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
  const state = replayTerrain7([id(0)], stock)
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
  const history = new Map(Array.from(origin.keys(), k => [k, new Uint8Array(32).fill(128)] as const))
  for (const byte of [0, 85, 127, 255]) {
    const a = replayTerrain7([id(0)], stock)
    a.batch(history, true)
    kinds.add(a.batch(new Map([[id(2), new Uint8Array(32).fill(byte)]])).get(id(2))!.terrain)
  }
  assert(kinds.size >= 3)
})

test('time-only center ignores latitude, invalid rings and diagonal exploration fail', () => {
  for (const sites of [
    [],
    [id(1)],
    [id(0), id(3, 3)],
    [id(0), id(524287)],
    Array.from({ length: 10 }, (_, i) => id(i * 4)),
  ])
    assert.throws(() => replayTerrain7(sites, stock))
  const game = replayTerrain7([id(0), id(0, 400000)], stock)
  const input = new Map(origin)
  for (const [k, v] of origin) input.set(k + 400000 * 1048576, v)
  const result = game.batch(input, true)
  assert.deepEqual(result.get(id(0)), result.get(id(0, 400000)))
  assert.throws(() => game.batch(draws([id(2, 2)])), /ANCHOR/)
})

// Same geometry as the World contribution tests. Supply synthetic samples here
// so replay stays independent of the chain's draw encoding.
const sites = [
  [-96, -80], [-32, -80], [96, -80],
  [-96, 0], [16, 16], [96, 0],
  [-96, 80], [0, 80], [96, 80],
] as const
function nine(seed: number, dx = 0, dy = 0) {
  const centers = sites.map(([x, y]) => id(x + dx, y + dy))
  const state = replayTerrain7(centers, stock)
  const keys = centers.flatMap((c) => [...origin.keys()].map((k) => c + (k - id(0))))
  const input = draws(keys, seed)
  const samples = draws(centers.map((_, slot) => slot), seed)
  centers.forEach((c, slot) => input.set(c, samples.get(slot)!))
  const cells = state.batch(input, true)
  assert.equal(cells.size, 81)
  return { state, centerPlots: centers.map((c) => cells.get(c)!) }
}

test('all nine slots retain the entire center across translations and respond to time', () => {
  const translations = [
    [1000, 300000], [-500000, -500000], [3000, 4000], [400000, 510000],
    [0, -190000], [200000, 0], [-132, 7], [1, 1],
  ] as const
  let previous: ReturnType<typeof nine>['centerPlots'] | undefined
  for (const seed of [1, 2, 3]) {
    const { centerPlots } = nine(seed)
    for (const [dx, dy] of translations)
      assert.deepEqual(nine(seed, dx, dy).centerPlots, centerPlots)
    if (previous)
      for (const [i, p] of centerPlots.entries())
        assert.notDeepEqual(p.cornersDm, previous[i]!.cornersDm)
    previous = centerPlots
  }
})

test('the eight-cell frontier must reach the old edge before replay can spend stocks', () => {
  const [x, y] = sites[0]
  const column = (offset: number) => Array.from({ length: 8 }, (_, i) => id(x - offset, y - 7 + i))
  for (const seed of [1, 2, 3]) {
    const a = nine(0).state
    const b = nine(0).state
    assert.throws(() => a.batch(draws(column(3), seed)), /TERRAIN_ANCHOR/)
    assert.deepEqual(a.remaining(), b.remaining())
    const admitted = a.batch(draws(column(2), seed))
    assert.deepEqual([...admitted.keys()], column(2))
    assert.deepEqual(admitted, b.batch(draws(column(2).reverse(), seed)))
    assert.deepEqual(a.remaining(), b.remaining())
  }
})
