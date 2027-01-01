import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  surfaceFee,
  surveyChoices,
  entryFee,
  planRoute,
  quoteRoute,
  travelBreakdown,
} from '../src/frontier.js'
import { worldId as id, openFrontier, worldNeighbors } from '@myaiworld/protocol'
const a = id(0, 0),
  b = id(1, 0),
  c = id(2, 0)
const via = [id(0, 1), id(1, 1), id(2, 1)]
const map = new Map([a, b, c, ...via].map((i) => [i, entryFee(i === b ? -3 : 1)]))
const empty = new Set<number>()
test('cheapest route avoids costly crossing, manual route pays each entry', () => {
  const r = planRoute(map, a, { to: c }, empty)
  assert.deepEqual(r.path, [a, ...via, c])
  assert.equal(r.fare, 400000000n)
  const manual = quoteRoute(map, a, [a, b, a, b, c, b])
  assert.equal(manual.fare, 2600000000n)
  assert.equal(manual.steps, 5)
  assert.throws(() => quoteRoute(map, a, [b, c]), /STALE/)
  assert.throws(() => quoteRoute(map, a, [a, c]), /ADJACENT/)
  assert.throws(() => quoteRoute(map, a, [a, id(-1, 0)]), /UNKNOWN/)
})
test('one common known origin for a batch, no travel if already there', () => {
  const t = id(1, -1),
    u = id(0, -1),
    v = id(-1, 0)
  const open = new Set([t, u, v])
  assert.equal(planRoute(map, a, { targets: [u, v] }, open).steps, 0)
  assert.throws(() => planRoute(map, a, { targets: [t, v] }, open), /SPLIT_BATCH/)
  assert.throws(() => planRoute(map, a, { targets: [t, t] }, open), /INVALID_TARGETS/)
  assert.throws(() => planRoute(map, a, { targets: [t] }, empty), /INVALID_TARGETS/)
  const m = new Map(map).set(id(0, -1), 1n)
  assert.deepEqual(planRoute(m, a, { targets: [t] }, open).path, [a, u])
  assert.throws(
    () =>
      planRoute(
        new Map([
          [a, 1n],
          [c, 1n],
        ]),
        a,
        { to: c },
        empty,
      ),
    /UNREACHABLE/,
  )
})
test('outer edge follows masks, no rectangular auto-fill or row wrap', () => {
  const start = id(127, 0),
    edge = id(128, 0),
    next = id(129, 0)
  const plot = { id: start, x: 127, z: 0, mask: 0 }
  assert.deepEqual(openFrontier([plot]), [])
  const open = new Set(openFrontier([{ ...plot, mask: 2 }]).map((p) => id(p.x, p.z)))
  assert.deepEqual([...open], [edge])
  const m = new Map([
    [start, 1n],
    [edge, 1n],
  ])
  assert.throws(() => planRoute(m, start, { targets: [next] }, open), /INVALID_TARGETS/)
  assert.deepEqual(planRoute(m, start, { to: edge }, empty).path, [start, edge])
  assert.throws(() => quoteRoute(m, start, [start, id(-128, 1)]), /ADJACENT/)
})
test('successful travel remains payable after registration rejection, loss or timeout', () => {
  for (const state of ['rejected', 'expired', { won: 0 }] as const)
    assert.deepEqual(travelBreakdown(3n, 100n, 2, state), {
      attached: 203n,
      travelDue: 3n,
      exploreDue: 0n,
      pending: 0n,
      refund: 200n,
    })
  assert.equal(travelBreakdown(3n, 100n, 2, 'invalidMove').refund, 203n)
  assert.equal(travelBreakdown(3n, 100n, 2, 'registered').pending, 200n)
  assert.equal(travelBreakdown(3n, 100n, 2, { won: 1 }).refund, 100n)
  assert.equal(travelBreakdown(3n, 100n, 0, { won: 0 }).travelDue, 3n)
  assert.equal(travelBreakdown(0n, 100n, 1, { won: 1 }).travelDue, 0n)
  assert.throws(() => travelBreakdown(0n, 100n, 1, { won: 2 }))
})

test('all 512 binary terrain layouts on a 3x3 grid match exhaustive simple paths', () => {
  const cells = Array.from({ length: 9 }, (_, i) => id(i % 3, Math.floor(i / 3)))
  for (let mask = 0; mask < 512; mask++) {
    const weights = cells.map((_, i) => (mask & (1 << i) ? 8n : 1n))
    const m = new Map(cells.map((cell, i) => [cell, weights[i]!]))
    let cheapest = 100n
    function visit(i: number, seen: number, total: bigint) {
      if (total >= cheapest) return
      if (i === 8) {
        cheapest = total
        return
      }
      for (const j of [i - 1, i + 1, i - 3, i + 3]) {
        if (j < 0 || j > 8 || Math.abs((i % 3) - (j % 3)) > 1 || seen & (1 << j)) continue
        visit(j, seen | (1 << j), total + weights[j]!)
      }
    }
    visit(0, 1, 0n)
    assert.equal(planRoute(m, cells[0]!, { to: cells[8]! }, empty).fare, cheapest)
  }
})

test('ten connected targets, multiple branches and order-independent landing', () => {
  const line = Array.from({ length: 10 }, (_, n) => id(-1 - n, 0))
  const chain = [...line].reverse()
  const known = new Set(map.keys())
  const frontier = new Set([line[0]!, id(0, -1)])
  const choices = surveyChoices(known, frontier, chain, 65536)
  assert.deepEqual(planRoute(map, a, { targets: chain }, choices).path, [a])
  const branches = [id(0, -1), ...chain.slice(1)]
  assert.equal(planRoute(map, a, { targets: branches }, choices).steps, 0)
  assert.throws(() => planRoute(map, a, { targets: [...branches, chain[0]!] }, choices))
  assert.equal(travelBreakdown(2n, 10n, 10, { won: 3 }).refund, 70n)
  assert.equal(surveyChoices(known, frontier, chain, known.size).size, 0)
  assert.ok(!surveyChoices(known, frontier, chain.slice(0, -1), 65536).has(chain[0]!))
  const seam = id(127, 0)
  assert.ok(surveyChoices(known, new Set([seam]), [seam], 65536).has(id(128, 0)))
})

test('governed travel can be free without making unknown cells traversable', () => {
  const plain = { reliefDm: 0, heightDm: 1, water: 0, forest: 0, mixed: false }
  assert.equal(surfaceFee({ ...plain, mixed: true }, 200n), 500n)
  assert.throws(() => surfaceFee(plain, 11n), /FARE/)
  const free = new Map([a, b, c].map((id) => [id, surfaceFee(plain, 0n)]))
  assert.deepEqual(planRoute(free, a, { to: c }, empty).path, [a, b, c])
  assert.equal(planPurchase(free, a, [c]).fare, 0n)
  assert.throws(() => quoteRoute(free, a, [a, via[0]!]), /UNKNOWN_STEP/)
  assert.equal(travelBreakdown(0n, 0n, 1, 'registered').pending, 0n)
})

test('immutable surface weights at each fare threshold, shore takes precedence', () => {
  const fee = (reliefDm: number, heightDm = 0, water = 0, forest = 0, mixed = false) =>
    surfaceFee({ reliefDm, heightDm, water, forest, mixed }) / 10_000_000n
  assert.deepEqual(
    [12, 13, 40, 41, 80, 81].map((v) => fee(v)),
    [10n, 15n, 15n, 30n, 30n, 50n],
  )
  assert.equal(fee(0, 1000, 0, 250), 20n)
  assert.equal(fee(0, 999, 0, 250, true), 25n)
  assert.equal(fee(0, -100, 1, 250, true), 50n)
  assert.equal(fee(0, -101, 1), 80n)
  assert.equal(fee(80, 0, 2), 30n)
})

test('explicit waypoints preserve repeated entries and reprice the whole journey', () => {
  const through = planRoute(map, a, { to: c }, empty, [b, a])
  assert.deepEqual(through.path, [a, b, a, ...via, c])
  assert.equal(through.fare, 1300000000n)
  assert.throws(() => planRoute(map, a, { to: c }, empty, [id(-1, 0)]), /UNKNOWN_STEP/)
})

import { planPurchase } from '../src/frontier.js'

test('multi-stop purchase respects the step budget and charges revisited plots', () => {
  assert.deepEqual(planPurchase(map, a, [a]), { path: [a], fare: 0n, steps: 0 })
  assert.deepEqual(planPurchase(map, a, [c]).path, [a, ...via, c])
  assert.deepEqual(planPurchase(map, a, [c], 2).path, [a, b, c])
  assert.deepEqual(planPurchase(map, a, [b, a, c]).path, [a, b, c])
  assert.throws(() => planPurchase(map, a, [c], 1), /UNREACHABLE/)
  assert.throws(() => planPurchase(map, a, [b, b]), /INVALID_TARGETS/)
  const island = id(10, 0)
  assert.throws(() => planPurchase(new Map(map).set(island, 1n), a, [island]), /UNREACHABLE/)
  const cross = new Map([a, b, id(-1, 0), id(0, -1), id(0, 1)].map((k) => [k, 1n]))
  const route = planPurchase(cross, a, [...cross.keys()].slice(1))
  assert.equal(route.steps, 7)
  assert.equal(route.fare, 7n)
})

import { replayTerrain8 } from '../src/terrain8.js'
test('sealed geography has canonical edges, single stock and no redraw', () => {
  const input = new Map([-1,0,1].flatMap(x=>[-1,0,1].map(z=>[id(x,z), new Uint8Array(32).fill(128+x+z)] as const)))
  const replay = () => replayTerrain8([a])
  const r = replay(), plots = r.batch(input,true)
  assert.deepEqual(plots, replay().batch(new Map([...input].reverse()),true))
  assert.equal(plots.get(a)!.cornersDm[3], plots.get(via[1]!)!.cornersDm[0])
  assert.throws(() => r.batch(input))
  const expected = [0, 1].map(i => [...plots.values()].reduce((sum, p) => sum + p.initial[i]!, 0))
  assert(expected[0]! > 12 && expected[1]! > 8)
  r.generated().fill(0)
  assert.deepEqual(r.generated(), expected)
})

test('explicit survey and order limits retain previous defaults', () => {
  const targets = Array.from({ length: 20 }, (_, i) => id(-i - 1, 0))
  const open = new Set(targets)
  assert.equal(planRoute(map, a, { targets, limit: 20 }, open).steps, 0)
  for (const limit of [undefined, 0, 7, 19, 21, 20.5]) {
    assert.throws(() => planRoute(map, a, { targets, limit }, open), /INVALID_TARGETS/)
    assert.throws(() => travelBreakdown(1n, 10n, 20, { won: 3 }, limit), /INVALID_RECEIPT/)
  }
  assert.equal(travelBreakdown(1n, 10n, 20, { won: 3 }, 20).refund, 170n)
  assert.throws(
    () => planRoute(map, a, { targets: [...targets, id(0, -1)], limit: 20 }, open),
    /INVALID_TARGETS/,
  )
  const line = Array.from({ length: 258 }, (_, i) => id(524000 + i, 524250))
  const m = new Map(line.map((cell) => [cell, 1n]))
  const order = Array.from({ length: 8 }, (_, i) => line[32 * (i + 1)]!).reverse()
  const start = line[0]!
  assert.deepEqual(planPurchase(m, start, order, 256, 8).path, line.slice(0, 257))
  assert.throws(
    () => planPurchase(m, start, [...order.slice(1), line[257]!], 256, 8),
    /UNREACHABLE/,
  )
  for (const limit of [undefined, 0, 7, 8.1, 1025])
    assert.throws(() => planPurchase(m, start, order, 256, limit), /INVALID_TARGETS/)
  assert.throws(() => planPurchase(m, start, [...order, start], 256, 8), /INVALID_TARGETS/)
  assert.throws(() => planPurchase(m, start, order, 4097, 8), /INVALID_TARGETS/)
  assert.throws(
    () => planPurchase(new Map(m).set(line[20]!, -1n), start, order, 256, 8),
    /UNKNOWN_STEP/,
  )
  assert.throws(
    () => planPurchase(new Map(m).set(id(0, 1), 1n), start, [...order.slice(1), id(0, 1)], 256, 8),
    /UNREACHABLE/,
  )
})

test('eight targets across four branches with repeated travel and high coordinates', () => {
  const mid = id(524250, 524250)
  const targets = worldNeighbors(mid).flatMap((n) => [
    n,
    worldNeighbors(n).find((q) => q - mid === 2 * (n - mid))!,
  ])
  const m = new Map([mid, ...targets].map((cell) => [cell, cell === mid ? 9n : 1n]))
  const result = planPurchase(m, mid, targets, 14, 8)
  assert.equal(result.fare, 38n)
  assert.equal(result.steps, 14)
  assert.ok(targets.every((t) => result.path.includes(t)))
  assert.throws(() => planPurchase(m, mid, targets, 13, 8), /UNREACHABLE/)
})

// Independent oracle: all walks at each exact length, no segment decomposition.
test('bounded purchase matches exhaustive walks for free and priced entries', () => {
  const cells = Array.from({ length: 9 }, (_, i) => id(i % 3, Math.floor(i / 3)))
  const neighbors = cells.map((cell) =>
    worldNeighbors(cell)
      .map((n) => cells.indexOf(n))
      .filter((i) => i >= 0),
  )
  for (let seed = 0; seed < 48; seed++) {
    const stop = 3 + (seed % 9)
    const weights = cells.map((_, i) => BigInt((((seed + 1) * (17 + i * 31)) ^ (seed << i)) % 7))
    const grid = new Map(cells.map((cell, i) => [cell, weights[i]!]))
    const targets = Array.from({ length: 1 + (seed % 8) }, (_, i) => (seed + 5 * i) % 9)
    const all = targets.reduce((mask, t) => mask | (1 << t), 0)
    let layer = new Map([[1, 0n]])
    let winner: { fare: bigint; steps: number } | undefined
    for (let steps = 0; steps <= stop; steps++) {
      const next = new Map<number, bigint>()
      for (const [key, fare] of layer) {
        const i = key >> 9,
          mask = key & 511
        if ((mask & all) === all && (!winner || fare < winner.fare)) winner = { fare, steps }
        for (const j of neighbors[i]!) {
          const k = (j << 9) | mask | (1 << j),
            price = fare + weights[j]!
          if (!next.has(k) || next.get(k)! > price) next.set(k, price)
        }
      }
      layer = next
    }
    const order = targets.map((i) => cells[i]!)
    const run = () => planPurchase(grid, cells[0]!, order, stop, 8)
    if (!winner) assert.throws(run, /UNREACHABLE/)
    else {
      const { path, fare, steps } = run()
      assert.ok(order.includes(path.at(-1)!) && order.every((t) => path.includes(t)))
      assert.deepEqual({ fare, steps }, winner)
      assert.deepEqual(quoteRoute(grid, cells[0]!, path), { path, fare, steps })
    }
  }
})

test('exact purchase stops at twelve, independently of the active order allowance', () => {
  const line = Array.from({ length: 14 }, (_, x) => id(x, 0))
  const map = new Map(line.map((n) => [n, 1n]))
  const targets = line.slice(1, 13).reverse()
  assert.deepEqual(planPurchase(map, a, targets, 256, 1024), quoteRoute(map, a, line.slice(0, 13)))
  assert.throws(() => planPurchase(map, a, line.slice(1), 256, 12), /INVALID_TARGETS/)
  assert.throws(() => planPurchase(map, a, line.slice(1), 256, 13), /ITINERARY_REQUIRED/)
  assert.equal(planPurchase(map, a, line.slice(1), 256, 13, line).fare, 13n)
})

test('explicit purchase quotes validate 1024 targets and all 4096 entries without subset search', () => {
  const line = Array.from({ length: 1026 }, (_, x) => id(x, 0))
  const map = new Map(line.map((n) => [n, 2n]))
  const targets = line.slice(1, 1025)
  const path = [a, ...Array.from({ length: 1536 }, () => [b, a]).flat(), ...targets]
  const quote = (route: number[], limit = 4096) => planPurchase(map, a, targets, limit, 1024, route)
  assert.deepEqual(quote(path), { path, steps: 4096, fare: 8192n })
  assert.throws(() => quote([...path, targets.at(-2)!]), /INVALID_ITINERARY/)
  assert.throws(() => quote(path, 4095), /INVALID_ITINERARY/)
  assert.throws(() => quote(path.slice(0, -1)), /INVALID_ITINERARY/)
  assert.throws(() => quote(line), /INVALID_ITINERARY/)
  assert.throws(() => quote([a, c, ...targets]), /NOT_ADJACENT/)
  assert.throws(() => quote([b, ...targets.slice(1)]), /STALE_START/)
  assert.throws(() => planPurchase(map, a, line.slice(1), 4096, 1024, line), /INVALID_TARGETS/)
  assert.throws(() => planPurchase(map, a, targets, 4096, 1024), /ITINERARY_REQUIRED/)
  assert.equal(planPurchase(map, a, [line[257]!], 257, 12).steps, 257)
})
