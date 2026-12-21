import { worldPoint, worldNeighbors } from './worldGrid.js'

// Four two-bit directions per byte, least significant pair first.
export function encodeRoute(path: readonly number[]) {
  if (!path.length) throw Error('EMPTY_ROUTE')
  const start = path[0]!
  worldPoint(start)
  const steps = path.length - 1
  const packed = new Uint8Array(Math.ceil(steps / 4))
  for (let i = 0; i < steps; i++) {
    const next = path[i + 1]!
    const dir = worldNeighbors(path[i]!).indexOf(next)
    if (dir < 0 || next < 0) throw Error('NOT_ADJACENT')
    packed[i >> 2] = packed[i >> 2]! | (dir << ((i % 4) * 2))
  }
  return { start, steps, packed }
}
export function replayRoute(start: number, steps: number, packed: Uint8Array) {
  worldPoint(start)
  if (
    !Number.isSafeInteger(steps) ||
    steps < 0 ||
    packed.length !== Math.ceil(steps / 4) ||
    (steps % 4 && packed.at(-1)! >> ((steps % 4) * 2))
  )
    throw Error('ROUTE_ENCODING')
  const path = [start]
  for (let i = 0; i < steps; i++) {
    const next = worldNeighbors(path[i]!)[(packed[i >> 2]! >> ((i % 4) * 2)) & 3]!
    if (next < 0) throw Error('COORDINATE')
    path.push(next)
  }
  return path
}
