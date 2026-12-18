export type Network = 'vara' | 'ethereum' | 'bsc'
export interface NetworkStatus {
  network: Network
  name: string
  genesisHash: string
  finalizedHeight: number
  finalizedHash: string
  symbol: string
  decimals: number
  checkedAt: string
}
export interface Cell {
  x: number
  z: number
}
export interface World {
  environment: 'dev' | 'test' | 'main'
  continent: Network
  country: { id: string; name: string; token: string }
  mode: 'preview'
  fees: { symbol: string; privateCell: number; publicCell: number }
  origin: Cell
  explored: Cell[]
  frontier: Cell[]
}
export type Presence = { type: 'presence'; sessions: number }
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
