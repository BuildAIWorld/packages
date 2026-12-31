// Replay an authenticated award set. No sampling or candidate search takes place here.
import { worldId, worldNeighbors, worldPoint } from '@myaiworld/protocol'

export interface Terrain7 {
  cornersDm: number[]
  heightDm: number
  reliefDm: number
  water: number
  mixed: boolean
  terrain: number
  forest: number
  vein: number
  ports: number
  family: number
  moisture: number
  initial: number[]
  drift: number[]
  flow: { kind: number; levelDm: number | null; outlet: { side: number; levelDm: number } | null }
}
type Draws = ReadonlyMap<number, Uint8Array>
type Vertex = { h: number; v: number }
const row = 1048579
const adjacent = [-1, 1, -row, row]
const clamp = (x: number, lo = -1024, hi = 1023) => Math.max(lo, Math.min(hi, x))
const trunc = (x: number) => Math.trunc(x) || 0
const round = (x: number) => Math.round(x) || 0
function keys(id: number) {
  const { x, z } = worldPoint(id)
  const a = z * row + x
  return [a, a + 1, a + row, a + row + 1]
}

function advance(ids: number[], draws: Draws, anchors: Map<number, Vertex>) {
  const pending = new Map<number, { shock: number; detail: number }>()
  for (const id of ids) {
    const r = draws.get(id)!
    keys(id).forEach((k, i) => {
      if (!anchors.has(k) && !pending.has(k))
        pending.set(k, { shock: r[4 + i]! - 128, detail: r[8 + i]! - 128 })
    })
  }
  const next = new Map<number, Vertex>()
  let work = 0
  while (pending.size) {
    const layer = []
    for (const [k, { shock, detail }] of pending) {
      if (++work > 16384) throw Error('TERRAIN_BUDGET')
      let h = 0,
        v = 0,
        n = 0
      for (const d of adjacent) {
        const p = anchors.get(k + d) ?? next.get(k + d)
        if (p) {
          h += p.h
          v += p.v
          n++
        }
      }
      if (!n) continue
      const base = trunc(h / n),
        prior = trunc(v / n)
      const impulse = shock >= 126 || shock < -126 ? shock : trunc(shock / 17)
      const trend = clamp(trunc((prior * 8) / 10) + impulse, -115, 115)
      layer.push({ k, base, prior, detail, trend })
    }
    if (!layer.length) throw Error('TERRAIN_ANCHOR')
    for (const { k, base, trend } of layer) {
      pending.delete(k)
      next.set(k, { h: base + trend, v: trend })
    }
    for (let pass = 0; pass < 2; pass++) {
      const changes = layer.map(({ k, base, prior, detail }) => {
        const p = next.get(k)!
        let h = 2 * p.h,
          v = 2 * p.v,
          n = 2
        for (const d of adjacent) {
          const peer = next.get(k + d)
          if (peer) {
            h += peer.h
            v += peer.v
            n++
          }
        }
        if (n === 2 && !pass) {
          h = 2 * base + round(((h - 2 * base) * 62) / 100)
          v = 2 * prior + round(((v - 2 * prior) * 62) / 100)
        }
        const target = round(h / n)
        const correction = pass ? trunc((41 - target) / 19) + trunc(detail / 48) : 0
        return { h: clamp(target + correction, -600, 4200), v: round(v / n) }
      })
      layer.forEach(({ k }, i) => next.set(k, changes[i]!))
    }
  }
  return next
}

function waterway(
  corners: number[],
  height: number,
  exits: number[],
  incoming: number[],
  due: boolean,
  r: Uint8Array,
): Terrain7['flow'] {
  const stop = (kind: number, levelDm: number | null) => ({ kind, levelDm, outlet: null })
  if (height <= 0 && !due) return stop(1, 0)
  if (!due && !incoming.length && r[12]! >= 2) return stop(0, null)
  const levelDm = Math.min(height, ...incoming)
  if (height - levelDm + 1 > 20) return stop(2, null)
  if (due) return stop(3, levelDm)
  const ends = [
    [0, 2],
    [1, 3],
    [0, 1],
    [2, 3],
  ] as const
  const options = exits.flatMap((side) => {
    const [a, b] = ends[side]!
    const floor = Math.floor((corners[a]! + corners[b]!) / 2)
    const out = Math.min(levelDm - 1, floor)
    return out >= 0 && floor - out + 1 <= 20 ? [{ side, floor, out }] : []
  })
  if (!options.length) return stop(exits.length ? 4 : 5, levelDm)
  const low = Math.min(...options.map((o) => o.floor))
  const best = options.filter((o) => o.floor === low)
  const { side, out } = best[r[15]! % best.length]!
  return { kind: 6, levelDm, outlet: { side, levelDm: out } }
}

function form(
  id: number,
  points: Vertex[],
  r: Uint8Array,
  due: boolean,
  origin: boolean,
  lookup: (id: number) => Terrain7 | undefined,
): Terrain7 {
  const cornersDm = points.map((p) => p.h),
    drift = points.map((p) => p.v)
  const heightDm = Math.floor(cornersDm.reduce((a, b) => a + b, 0) / 4)
  const reliefDm = Math.max(...cornersDm) - Math.min(...cornersDm)
  let humid = 0,
    mineral = 0,
    n = 0,
    ports = 0
  const exits: number[] = [],
    incoming: number[] = []
  worldNeighbors(id).forEach((j, side) => {
    if (j < 0) return
    const p = lookup(j)
    if (!p) {
      exits.push(side)
      return
    }
    humid += p.moisture
    mineral += p.vein
    n++
    if (p.flow.outlet?.side === (side ^ 1)) {
      ports |= 1 << side
      incoming.push(p.flow.outlet.levelDm)
    }
  })
  const flow = waterway(cornersDm, heightDm, exits, incoming, due, r)
  if (flow.outlet) ports |= 1 << flow.outlet.side
  const water = flow.kind === 6 ? 3 : Math.min(2, flow.kind)
  const mixed = cornersDm.some((h) => (water ? h > 0 : h <= 0))
  const terrain = water
    ? 1 - water
    : reliefDm > 40
      ? 4
      : mixed || reliefDm > 12
        ? 3
        : heightDm >= 1000
          ? 2
          : 1
  const moisture = clamp(
    trunc((3 * humid) / (4 * Math.max(1, n))) + 2 * (r[16]! - 128) + (water ? 350 : 0),
  )
  const vein = clamp(
    trunc((3 * mineral) / (4 * Math.max(1, n))) + 3 * (r[17]! - 128) + (reliefDm > 28 ? 180 : 0),
  )
  const latitude = clamp(Math.floor((81920 - worldPoint(id).z) / 2048), -10, 80)
  const cold = (origin && !n ? 0 : (latitude - 35) * 12) + trunc(Math.max(0, heightDm) / 6)
  const family = water || cold > 620 ? 0 : r[18]! < trunc((cold + 260) / 3) ? 1 : 2
  const forest = family ? clamp(180 + moisture + 3 * (r[19]! - 128)) : -1024
  const wood = water
    ? 0
    : trunc((clamp(forest + 850 - 6 * reliefDm, 0, 1600) * (10 + (r[2]! % 24))) / 1600)
  const ore =
    water && vein < 600 ? 0 : trunc((clamp(vein + 720, 0, 1600) * (1 + (r[3]! % 20))) / 1600)
  return {
    cornersDm,
    drift,
    heightDm,
    reliefDm,
    water,
    mixed,
    terrain,
    forest,
    vein,
    ports,
    flow,
    family,
    moisture,
    initial: [wood, ore],
  }
}

export function replayTerrain7(centers: readonly number[], stock: readonly [number, number]) {
  if (
    !centers.length ||
    centers.length > 9 ||
    (centers.length === 1 && centers[0] !== worldId(0, 0)) ||
    stock.length !== 2 ||
    stock.some((n) => !Number.isSafeInteger(n) || n < 0)
  )
    throw Error('TERRAIN_ORIGIN')
  const sites = centers.map(worldPoint)
  for (const [i, { x, z }] of sites.entries()) {
    if (
      x < -524287 ||
      z < -524287 ||
      x > 524286 ||
      z > 524286 ||
      sites.slice(0, i).some((p) => Math.max(Math.abs(x - p.x), Math.abs(z - p.z)) < 4)
    )
      throw Error('TERRAIN_ORIGIN')
  }
  const slots = [...centers]
  const axial = new Set(slots.flatMap((k) => worldNeighbors(k)))
  const origins = new Set<number>()
  for (const { x, z } of sites)
    for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) origins.add(worldId(x + a, z + b))
  if (origins.size !== 9 * centers.length) throw Error('TERRAIN_ORIGIN')
  const cells = new Map<number, Terrain7>(),
    vertices = new Map<number, Vertex>()
  let balance = [...stock],
    dry = sites.map(() => 0)
  function batch(draws: Draws, origin = false) {
    if (!draws.size || (!origin && draws.size > 64)) throw Error('TERRAIN_CAPACITY')
    const ids = [...draws.keys()].sort((a, b) => a - b)
    for (const id of ids) {
      worldPoint(id)
      const r = draws.get(id)
      if (cells.has(id) || !(r instanceof Uint8Array) || r.length !== 32)
        throw Error('REVEAL_INPUT')
    }
    const staged = new Map<number, Terrain7>()
    if (origin) {
      if (cells.size || ids.length !== origins.size || ids.some((id) => !origins.has(id)))
        throw Error('TERRAIN_ORIGIN')
    } else {
      const reached = new Set(ids.filter((id) => worldNeighbors(id).some((j) => cells.has(j))))
      for (const id of reached) for (const j of worldNeighbors(id)) if (draws.has(j)) reached.add(j)
      if (reached.size !== ids.length) throw Error('TERRAIN_ANCHOR')
    }
    const next = origin ? new Map<number, Vertex>() : advance(ids, draws, vertices)
    const funds = balance.slice(),
      progress = dry.slice()
    const layers = origin
      ? [
          slots,
          ids.filter((k) => axial.has(k)),
          ids.filter((k) => !axial.has(k) && !slots.includes(k)),
        ]
      : [ids]
    for (const layer of layers) {
      if (origin && layer !== slots)
        for (const [k, p] of advance(layer, draws, next)) next.set(k, p)
      for (const id of layer) {
        const { x, z } = worldPoint(id)
        const r = draws.get(id)!
        const eligible = origin
          ? []
          : sites.flatMap((s, i) =>
              progress[i]! < 64 && Math.abs(s.x - x) + Math.abs(s.z - z) <= 64 ? [i] : [],
            )
        const points = keys(id).map((k, i) => {
          if (layer === slots) {
            const base = (((r[0]! + 256 * r[1]!) * 4801) >> 16) - 600
            const shock = r[4 + i]! - 128
            const v = clamp(shock >= 126 || shock < -126 ? shock : trunc(shock / 17), -115, 115)
            next.set(k, { h: clamp(base + v, -600, 4200), v })
          }
          return vertices.get(k) ?? next.get(k)!
        })
        const p = form(
          id,
          points,
          r,
          eligible.some((i) => progress[i] === 63),
          origin,
          (j) => staged.get(j) ?? cells.get(j),
        )
        for (const i of eligible) progress[i] = p.water >= 2 ? 64 : progress[i]! + 1
        p.initial = p.initial.map((n, i) => {
          const amount = Math.min(n, funds[i]!)
          funds[i] = funds[i]! - amount
          return amount
        })
        staged.set(id, p)
      }
    }
    balance = funds
    dry = progress
    for (const [k, p] of next) vertices.set(k, p)
    for (const [id, p] of staged) cells.set(id, p)
    return structuredClone(staged)
  }
  return { batch, remaining: () => balance.slice() }
}
