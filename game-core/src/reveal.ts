// Surface v4 replay. The caller provides the verified per-cell draws in one sealed
// batch. No coordinates outside this batch can be queried from a seed.
import { worldId, worldPoint, worldNeighbors } from '@myaiworld/protocol'
export interface Landform {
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
  sale: boolean
}
const div = (n: number, d: number) => Math.trunc(n / d)
const clamp = (n: number, lo = -1024, hi = 1023) => Math.max(lo, Math.min(hi, n))
export function replayReveals(centers: readonly number[], stock: readonly [number, number]) {
  const sites = centers.map((id) => ({ ...worldPoint(id), dry: 0 }))
  const map = new Map<number, Landform>()
  let [wood, ore] = stock
  function form(id: number, r: Uint8Array, origin: boolean) {
    const { x, z } = worldPoint(id)
    const corners = new Array<number | undefined>(4).fill(undefined)
    let count = 0,
      bed = 0,
      mineral = 0,
      humid = 0,
      ridges = 0,
      ports = 0,
      open = 15
    for (let dz = -1; dz <= 1; dz++)
      for (let dx = -1; dx <= 1; dx++) {
        if ([x + dx, z + dz].some((n) => n < -524288 || n >= 524288)) continue
        const p = map.get(worldId(x + dx, z + dz))
        if (!p) continue
        for (let i = 0; i < 4; i++) {
          const a = (i & 1) - dx,
            b = (i >> 1) - dz
          if (a < 0 || a > 1 || b < 0 || b > 1) continue
          const v = p.cornersDm[a + 2 * b]!
          if (corners[i] !== undefined && corners[i] !== v) throw Error('BROKEN_VERTEX')
          corners[i] = v
        }
        if (Math.abs(dx) + Math.abs(dz) !== 1) continue
        const edge = dx === -1 ? 0 : dx === 1 ? 1 : dz === -1 ? 2 : 3
        open &= ~(1 << edge)
        ports |= ((p.ports >> (edge ^ 1)) & 1) << edge
        count++
        bed += p.heightDm
        mineral += p.vein
        humid += p.moisture
        ridges += Number(p.reliefDm > 28)
      }
    const b = (i: number) => r[i]!
    const n = Math.max(1, count),
      h = count ? div(bed, n) : 24
    const ridge = b(4) < 18 + div(90 * ridges, n)
    const delta = ridge ? 18 + div(b(5), 3) : b(5) < 32 ? -24 - div(b(6), 4) : div(b(6), 20) - 6
    const cornersDm = corners.map(
      (v, i) =>
        v ??
        (origin
          ? 24 + div(b(7 + i), 40)
          : clamp(h + delta + (ridge ? div(b(7 + i), 3) - 42 : div(b(7 + i), 26) - 5), -600, 4200)),
    )
    const heightDm = cornersDm.reduce((a, b) => a + b, 0) >> 2
    const reliefDm = Math.max(...cornersDm) - Math.min(...cornersDm)
    const near = origin
      ? []
      : sites.filter((p) => p.dry < 64 && Math.abs(x - p.x) + Math.abs(z - p.z) <= 64)
    let water = origin
      ? 0
      : near.some((p) => p.dry === 63)
        ? 2
        : heightDm <= 0
          ? 1
          : ports || b(11) < 7
            ? 3
            : b(12) < 6
              ? 2
              : 0
    if (water === 3) {
      let side = ports && b(13) < 165 ? (31 - Math.clz32(ports & -ports)) ^ 1 : b(14) & 3
      for (let i = 0; i < 4; i++) {
        if (open & (1 << side) && worldNeighbors(id)[side] !== -1) {
          ports |= 1 << side
          break
        }
        side = (side + 1) & 3
      }
      if (!(ports & open) || b(15) < 38) {
        water = 2
        ports &= ~open
      }
    }
    for (const p of near) p.dry = water >= 2 ? 64 : p.dry + 1
    const mixed = !origin && cornersDm.some((v) => (water ? v > 0 : v <= 0))
    const moisture = clamp(div(div(humid * 3, n) + (b(16) - 128) * 8, 4) + (water ? 350 : 0))
    const vein = clamp(div(div(mineral * 3, n), 4) + (b(17) - 128) * 3 + (ridge ? 180 : 0))
    const lat = clamp(Math.floor((81920 - z) / 2048), -10, 80)
    const cold = (lat - 35) * 12 + div(Math.max(0, heightDm), 6)
    const family = water || cold > 620 ? 0 : b(18) < div(cold + 260, 3) ? 1 : 2
    const forest =
      family === 0 ? -1024 : clamp(180 + moisture + (b(19) - 128) * 3 - div(Math.max(0, cold), 2))
    const terrain = water
      ? 1 - water
      : reliefDm > 40
        ? 4
        : mixed || reliefDm > 12
          ? 3
          : heightDm >= 1000
            ? 2
            : 1
    const trees = water
      ? 0
      : div(clamp(forest + 850 - reliefDm * 6, 0, 1600) * (10 + (b(2) % 24)), 1600)
    const rock =
      water && vein < 600
        ? 0
        : div(clamp(vein + 720 + reliefDm * 4, 0, 1600) * (1 + (b(3) % 20)), 1600)
    const w = Math.min(wood, Math.max(origin ? 4 : 0, trees)),
      o = Math.min(ore, Math.max(origin ? 1 : 0, rock))
    wood -= w
    ore -= o
    return {
      cornersDm,
      heightDm,
      reliefDm,
      water,
      mixed,
      terrain,
      forest,
      vein,
      ports,
      family,
      moisture,
      initial: [w, o],
      sale: terrain > 0 && (origin || b(1) >= 36),
    }
  }
  return {
    batch(draws: ReadonlyMap<number, Uint8Array>, origin = false) {
      const ids = [...draws.keys()].sort((a, b) => a - b)
      for (const id of ids) {
        worldPoint(id)
        if (map.has(id) || draws.get(id)?.length !== 32) throw Error('REVEAL_INPUT')
      }
      const result = new Map<number, Landform>()
      for (const id of ids) {
        const row = form(id, draws.get(id)!, origin)
        map.set(id, row)
        result.set(id, structuredClone(row))
      }
      return result
    },
    remaining: () => [wood, ore],
  }
}
