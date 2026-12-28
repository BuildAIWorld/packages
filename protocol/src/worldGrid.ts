// Shared world coordinate and neighbour-mask encoding. Grid 2 sorts by signed z, then x.
import { coordinateOffset as offset, checkPoint } from './coordinates.js'

const stride = offset * 2
export function worldId(x: number, z: number) {
  checkPoint(x, z)
  return (z + offset) * stride + x + offset
}
export function worldPoint(id: number) {
  if (!Number.isSafeInteger(id) || id < 0 || id >= stride ** 2) throw Error('NON_CANONICAL')
  return { x: (id % stride) - offset, z: Math.floor(id / stride) - offset }
}
export function openFrontier(plots: readonly { id: number; x: number; z: number; mask: number }[]) {
  const known = new Set(plots.map((p) => p.id))
  const result: { x: number; z: number }[] = []
  for (const { x, z, mask } of plots) {
    const add = (bit: number, x: number, z: number) => {
      if (!(mask & bit)) return
      const id = worldId(x, z)
      if (known.has(id)) return
      known.add(id)
      result.push({ x, z })
    }
    add(1, x - 1, z)
    add(2, x + 1, z)
    add(4, x, z - 1)
    add(8, x, z + 1)
  }
  return result
}

// West, east, -z, +z. Keep the slot for an unrepresentable neighbour.
const directions = [
  [-1, 0],
  [1, 0],
  [0, -1],
  [0, 1],
] as const
export function worldNeighbors(id: number) {
  const { x, z } = worldPoint(id)
  return directions.map(([dx, dz]) => {
    const a = x + dx,
      b = z + dz
    return a < -offset || a >= offset || b < -offset || b >= offset ? -1 : worldId(a, b)
  })
}
