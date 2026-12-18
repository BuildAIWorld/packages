import type { Cell, World } from '@myaiworld/protocol'

export const key = ({ x, z }: Cell) => x + ',' + z

/** One shared, immutable exploration snapshot per round. Never send hidden terrain. */
export function frontierOf(explored: readonly Cell[]): Cell[] {
  const known = new Set(explored.map(key))
  const border = new Map<string, Cell>()
  for (const { x, z } of explored) {
    for (const next of [
      { x: x + 1, z },
      { x: x - 1, z },
      { x, z: z + 1 },
      { x, z: z - 1 },
    ]) {
      if (!known.has(key(next))) border.set(key(next), next)
    }
  }
  return [...border.values()]
}

// Integer demo prices only. Real chain values must use token base units.
export function previewFees(fees: World['fees'], selection: readonly string[]) {
  const count = new Set(selection).size
  return { maximum: count * fees.privateCell, publicRefund: fees.privateCell - fees.publicCell }
}

export * from './blueprints/structure.js'
