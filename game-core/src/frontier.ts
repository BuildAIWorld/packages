// Pure planning on a single finalized snapshot. No wallet or network access.
import { worldNeighbors, worldPoint } from '@myaiworld/protocol'

export type TravelMap = ReadonlyMap<number, bigint> // entry cost in native base units
export type Destination = { to: number } | { targets: readonly number[]; limit?: number }
export function entryFee(elevation: number, base = 100_000_000n) {
  // Temporary v1 elevation mapping until the v2 biome table is frozen.
  if (!Number.isInteger(elevation) || elevation < -3 || elevation > 4 || base <= 0n)
    throw Error('FARE')
  return (
    base *
    BigInt(elevation <= -2 ? 8 : elevation <= 0 ? 5 : elevation <= 2 ? 1 : elevation === 3 ? 3 : 5)
  )
}
// TravelManifest v1 uses immutable terrain, independent of weather and harvests.
export function surfaceFee(
  surface: {
    water: number
    heightDm: number
    reliefDm: number
    mixed: boolean
    forest: number
  },
  base = 100_000_000n,
) {
  const { water, heightDm, reliefDm, mixed, forest } = surface
  if (
    ![water, heightDm, reliefDm, forest].every(Number.isSafeInteger) ||
    water < 0 ||
    water > 255 ||
    reliefDm < 0 ||
    typeof mixed !== 'boolean' ||
    base < 0n ||
    base % 10n !== 0n
  )
    throw Error('FARE')
  const unit = base / 10n
  if (water) return unit * (water === 1 ? (heightDm < -100 ? 80n : 50n) : 30n)
  const land =
    reliefDm > 80 ? 50n : reliefDm > 40 ? 30n : reliefDm > 12 || heightDm >= 1000 ? 15n : 10n
  return unit * (land + (mixed ? 15n : forest >= 250 ? 5n : 0n))
}

// Extend the visible frontier through selected targets only, never through pending orders.
export function surveyChoices(
  known: ReadonlySet<number>,
  frontier: ReadonlySet<number>,
  targets: readonly number[],
  capacity: number,
) {
  const choices = new Set<number>()
  if (known.size >= capacity) return choices
  const add = (id: number) => {
    if (id >= 0 && !known.has(id)) choices.add(id)
  }
  frontier.forEach(add)
  const pending = new Set(targets)
  for (const id of choices) {
    if (pending.delete(id)) worldNeighbors(id).forEach(add)
  }
  return choices
}

function cost(map: TravelMap, id: number) {
  const value = map.get(id)
  if (value === undefined || value < 0n) throw Error('UNKNOWN_STEP')
  return value
}
export function quoteRoute(map: TravelMap, start: number, path: readonly number[]) {
  if (path[0] !== start) throw Error('STALE_START')
  worldPoint(start)
  cost(map, start)
  let fare = 0n
  for (let i = 1; i < path.length; i++) {
    const next = path[i]!
    if (next < 0 || !worldNeighbors(path[i - 1]!).includes(next)) throw Error('NOT_ADJACENT')
    fare += cost(map, next)
  }
  return { path, fare, steps: path.length - 1 }
}

type Visit = { estimate: bigint; id: number; fare: bigint; steps: number; previous?: number }
function before(a: Visit, b: Visit) {
  if (a.estimate !== b.estimate) return a.estimate < b.estimate
  return a.fare !== b.fare ? a.fare < b.fare : a.steps !== b.steps ? a.steps < b.steps : a.id < b.id
}
class Queue {
  items: Visit[] = []
  push(v: Visit) {
    const q = this.items
    let i = q.length
    while (i > 0) {
      const parent = (i - 1) >> 1
      if (!before(v, q[parent]!)) break
      q[i] = q[parent]!
      i = parent
    }
    q[i] = v
  }
  pop() {
    const q = this.items,
      first = q[0]!,
      last = q.pop()!
    if (q.length) {
      let i = 0
      while (2 * i + 1 < q.length) {
        let j = 2 * i + 1
        if (j + 1 < q.length && before(q[j + 1]!, q[j]!)) j++
        if (!before(q[j]!, last)) break
        q[i] = q[j]!
        i = j
      }
      q[i] = last
    }
    return first
  }
}

// open includes active, unknown targets reachable through the signed batch.
export function planRoute(
  map: TravelMap,
  start: number,
  destination: Destination,
  open: ReadonlySet<number>,
  via: readonly number[] = [],
): ReturnType<typeof quoteRoute> {
  if (via.length) {
    const path = [start]
    for (const goal of [...via.map((to) => ({ to })), destination]) {
      const segment = planRoute(map, path.at(-1)!, goal, open)
      for (const step of segment.path.slice(1)) path.push(step)
    }
    return quoteRoute(map, start, path)
  }
  cost(map, start)
  const goals = new Set<number>()
  if ('to' in destination) {
    cost(map, destination.to)
    goals.add(destination.to)
  } else {
    const ids = destination.targets
    const limit = destination.limit ?? 10
    if (
      !ids.length ||
      !Number.isInteger(limit) ||
      limit < 0 ||
      limit > 20 ||
      ids.length > limit ||
      new Set(ids).size !== ids.length ||
      ids.some((id) => !open.has(id) || map.has(id))
    )
      throw Error('INVALID_TARGETS')
    // A landing must touch every connected component of the unknown set.
    const remaining = new Set(ids)
    let first = true
    for (const root of ids) {
      if (!remaining.delete(root)) continue
      const adjacent = new Set<number>()
      const component = [root]
      for (const cell of component) {
        for (const next of worldNeighbors(cell)) {
          if (next < 0) continue
          if (remaining.delete(next)) component.push(next)
          else if (map.has(next)) adjacent.add(next)
        }
      }
      if (first) adjacent.forEach((id) => goals.add(id))
      else for (const id of goals) if (!adjacent.has(id)) goals.delete(id)
      first = false
    }
    if (!goals.size) throw Error('SPLIT_BATCH')
  }
  const queue = new Queue(),
    best = new Map<number, Visit>()
  const goal = 'to' in destination ? worldPoint(destination.to) : undefined
  let minimum = cost(map, start)
  if (goal) for (const fee of map.values()) if (fee < minimum) minimum = fee
  function relax(step: Omit<Visit, 'estimate'>) {
    const { x, z } = worldPoint(step.id)
    const distance = goal ? Math.abs(x - goal.x) + Math.abs(z - goal.z) : 0
    const v = { ...step, estimate: step.fare + minimum * BigInt(distance) }
    const known = best.get(v.id)
    if (known && !before(v, known)) return
    best.set(v.id, v)
    queue.push(v)
  }
  relax({ id: start, steps: 0, fare: 0n })
  while (queue.items.length) {
    const v = queue.pop()
    if (best.get(v.id) !== v) continue
    if (goals.has(v.id)) {
      const path: number[] = []
      for (let id: number | undefined = v.id; id !== undefined; id = best.get(id)!.previous)
        path.push(id)
      return quoteRoute(map, start, path.reverse())
    }
    for (const id of worldNeighbors(v.id)) {
      if (id >= 0 && map.has(id))
        relax({ id, previous: v.id, steps: v.steps + 1, fare: v.fare + cost(map, id) })
    }
  }
  throw Error('UNREACHABLE')
}

// Expected receipt for UI reconciliation. Only finalized chain events prove destruction.
export function travelBreakdown(
  fare: bigint,
  unit: bigint,
  count: number,
  outcome: 'invalidMove' | 'rejected' | 'registered' | 'expired' | { won: number },
  surveyLimit = 10,
) {
  const won = typeof outcome === 'object' ? outcome.won : 0
  if (
    fare < 0n ||
    unit < 0n ||
    !Number.isInteger(count) ||
    count < 0 ||
    !Number.isInteger(surveyLimit) ||
    surveyLimit < 0 ||
    surveyLimit > 20 ||
    count > surveyLimit ||
    !Number.isInteger(won) ||
    won < 0 ||
    won > count
  )
    throw Error('INVALID_RECEIPT')
  const attached = fare + unit * BigInt(count)
  const travelDue = outcome === 'invalidMove' ? 0n : fare
  const pending = outcome === 'registered' ? unit * BigInt(count) : 0n
  const exploreDue = unit * BigInt(won)
  return {
    attached,
    travelDue,
    exploreDue,
    pending,
    refund: attached - travelDue - exploreDue - pending,
  }
}

type Path = { id: number; fare: bigint; steps: number; previous?: Path }
type Tour = { fare: bigint; steps: number; segment: Path; previous?: Tour }

// Paths at a fixed depth are finalized together. An earlier path to the same cell
// dominates a later one only if the earlier path is at least as cheap.
function segments(
  from: number,
  goals: readonly number[],
  limit: number,
  neighbors: (id: number) => readonly { id: number; fee: bigint }[],
) {
  const paths = goals.map((): Path[] => [])
  const best = new Map([[from, 0n]])
  let layer = new Map<number, Path>([[from, { id: from, fare: 0n, steps: 0 }]])
  for (let steps = 1; steps <= limit && layer.size; steps++) {
    const next = new Map<number, Path>()
    let min: bigint | undefined
    for (const previous of layer.values()) {
      for (const { id, fee } of neighbors(previous.id)) {
        const fare = previous.fare + fee
        const known = best.get(id)
        if (known !== undefined && known <= fare) continue
        best.set(id, fare)
        next.set(id, { id, fare, steps, previous })
        if (min === undefined || fare < min) min = fare
      }
    }
    let complete = true
    for (const [i, id] of goals.entries()) {
      if (id === from) continue
      const path = next.get(id)
      if (path) paths[i]!.push(path)
      // Nonnegative entry prices bound every continuation from this layer.
      const fee = best.get(id)
      if (fee === undefined || (min !== undefined && min < fee)) complete = false
    }
    if (complete) break
    layer = next
  }
  return paths
}

function extend(tours: Tour[], segment: Path, limit: number, previous?: Tour) {
  const steps = (previous?.steps ?? 0) + segment.steps
  if (steps > limit) return
  const fare = (previous?.fare ?? 0n) + segment.fare
  if (tours.some((t) => t.steps <= steps && t.fare <= fare)) return
  for (let i = tours.length - 1; i >= 0; i--) {
    const t = tours[i]!
    if (steps <= t.steps && fare <= t.fare) tours.splice(i, 1)
  }
  tours.push({ fare, steps, segment, previous })
}

export const exactPurchaseLimit = 12

// Split any feasible tour by first arrival at each requested target. Replacing
// any segment with a dominating one preserves feasibility, even when the
// replacement passes another requested target early. Only target indices use bits.
export function planPurchase(
  map: TravelMap,
  start: number,
  targets: readonly number[],
  limit = 256,
  targetLimit = 4,
  route?: readonly number[],
) {
  if (
    !targets.length ||
    !Number.isInteger(targetLimit) ||
    targetLimit < 0 ||
    targetLimit > 1024 ||
    targets.length > targetLimit ||
    new Set(targets).size !== targets.length ||
    !Number.isInteger(limit) ||
    limit < 0 ||
    limit > 4096
  )
    throw Error('INVALID_TARGETS')
  for (const id of [start, ...targets]) {
    worldPoint(id)
    cost(map, id)
  }
  // A supplied itinerary is a quote, never a claim of optimality.
  if (route !== undefined) {
    if (!route.length || route.length - 1 > limit || !targets.includes(route.at(-1)!))
      throw Error('INVALID_ITINERARY')
    const visited = new Set(route)
    if (!targets.every((id) => visited.has(id))) throw Error('INVALID_ITINERARY')
    return quoteRoute(map, start, route)
  }
  // Stop before any bit shifts or allocations indexed by the set of targets.
  if (targets.length > exactPurchaseLimit) throw Error('ITINERARY_REQUIRED')
  const goals = targets.filter((id) => id !== start)
  if (!goals.length) return quoteRoute(map, start, [start])
  if (goals.length > limit) throw Error('UNREACHABLE')
  const cache = new Map<number, { id: number; fee: bigint }[]>()
  function neighbors(cell: number) {
    let edges = cache.get(cell)
    if (!edges) {
      edges = worldNeighbors(cell)
        .filter((id) => id >= 0 && map.has(id))
        .map((id) => ({ id, fee: cost(map, id) }))
      cache.set(cell, edges)
    }
    return edges
  }

  // Every other segment consumes at least one step.
  const budget = limit - goals.length + 1
  const first = segments(start, goals, budget, neighbors)
  // A later target may need more than the first-segment budget in a direct
  // trip, so only reject when no first target can be reached.
  if (!first.some((paths) => paths.length)) throw Error('UNREACHABLE')
  const edges = goals.length === 1 ? [] : goals.map((id) => segments(id, goals, budget, neighbors))
  const all = (1 << goals.length) - 1
  const table = Array.from({ length: all + 1 }, () => goals.map((): Tour[] => []))
  for (const [i, paths] of first.entries())
    for (const path of paths) extend(table[1 << i]![i]!, path, limit)
  for (let mask = 1; mask < all; mask++) {
    for (const [i, tours] of table[mask]!.entries()) {
      if (!tours.length) continue
      for (const [j, paths] of edges[i]!.entries()) {
        if (mask & (1 << j)) continue
        const next = table[mask | (1 << j)]![j]!
        for (const tour of tours) for (const path of paths) extend(next, path, limit, tour)
      }
    }
  }
  let winner: Tour | undefined
  for (const tours of table[all]!)
    for (const t of tours)
      if (!winner || t.fare < winner.fare || (t.fare === winner.fare && t.steps < winner.steps))
        winner = t
  if (!winner) throw Error('UNREACHABLE')
  const path: number[] = []
  for (let tour: Tour | undefined = winner; tour; tour = tour.previous)
    for (let step = tour.segment; step.previous; step = step.previous) path.push(step.id)
  path.push(start)
  return quoteRoute(map, start, path.reverse())
}
