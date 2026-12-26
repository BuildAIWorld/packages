// Pure planning on a single finalized snapshot. No wallet or network access.
import { worldNeighbors, worldPoint } from '@myaiworld/protocol'

export type TravelMap = ReadonlyMap<number, bigint> // entry cost in native base units
export type Destination = { to: number } | { targets: readonly number[] }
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
    if (
      !ids.length ||
      ids.length > 10 ||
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
) {
  const won = typeof outcome === 'object' ? outcome.won : 0
  if (
    fare < 0n ||
    unit < 0n ||
    !Number.isInteger(count) ||
    count < 0 ||
    count > 10 ||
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

// Layer by step count. A cheaper arrival with more steps cannot invalidate
// an earlier arrival that can still finish inside the signed route limit.
export function planPurchase(
  map: TravelMap,
  start: number,
  targets: readonly number[],
  limit = 256,
) {
  if (
    !targets.length ||
    targets.length > 4 ||
    new Set(targets).size !== targets.length ||
    !Number.isInteger(limit) ||
    limit < 0 ||
    limit > 256
  )
    throw Error('INVALID_TARGETS')
  cost(map, start)
  const bits = new Map(
    targets.map((id, i) => {
      cost(map, id)
      return [id, 1 << i] as const
    }),
  )
  const all = (1 << targets.length) - 1
  type Node = { id: number; mask: number; fare: bigint; prev?: Node }
  const first: Node = { id: start, mask: bits.get(start) ?? 0, fare: 0n }
  const key = (v: Node) => v.id * 16 + v.mask
  let layer = new Map([[key(first), first]])
  const best = new Map<number, bigint>([[key(first), 0n]])
  let goal: Node | undefined
  for (let steps = 0; steps <= limit && layer.size; steps++) {
    const next = new Map<number, Node>()
    for (const from of layer.values()) {
      if (goal && from.fare >= goal.fare) continue
      if (from.mask === all) {
        goal = from
        continue
      }
      if (steps === limit) continue
      for (const id of worldNeighbors(from.id)) {
        if (!map.has(id)) continue
        const v = {
          id,
          mask: from.mask | (bits.get(id) ?? 0),
          fare: from.fare + cost(map, id),
          prev: from,
        }
        const k = key(v)
        const previous = best.get(k)
        if (previous !== undefined && previous <= v.fare) continue
        best.set(k, v.fare)
        next.set(k, v)
      }
    }
    layer = next
  }
  if (!goal) throw Error('UNREACHABLE')
  const path: number[] = []
  for (let v: Node | undefined = goal; v; v = v.prev) path.push(v.id)
  return quoteRoute(map, start, path.reverse())
}
