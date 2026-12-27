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

// Render only the finalized snapshot. All candidates share this frontier until the next round.
export function landMap(state: import('@myaiworld/protocol').LandSnapshot) {
  const explored = [...state.genesis, ...state.plots.map(({ x, z }) => ({ x, z }))]
  const frontier = frontierOf(explored).filter(
    ({ x, z }) =>
      Math.abs(x) <= Math.floor(state.width / 2) && Math.abs(z) <= Math.floor(state.height / 2),
  )
  return { explored, frontier, fees: state.fees }
}

// One country per snapshot. Only a shared edge connects parcels, never a corner.
export function holdings({
  plots,
  owner,
}: Pick<import('@myaiworld/protocol').LandSnapshot, 'plots' | 'owner'>) {
  const remaining = new Map(
    plots.filter((p) => p.private && p.discoverer === owner).map((p) => [key(p), p]),
  )
  const groups: (typeof plots)[] = []
  for (const [id, first] of remaining) {
    remaining.delete(id)
    const group = [first]
    for (const p of group) {
      for (const neighbor of frontierOf([p])) {
        const next = remaining.get(key(neighbor))
        if (next) {
          remaining.delete(key(next))
          group.push(next)
        }
      }
    }
    groups.push(group)
  }
  return groups.sort((a, b) => b.length - a.length)
}

// Coordinates are centered on the open matrix, including for even side lengths.
export function wildernessFrontier(explored: readonly Cell[], side: number) {
  const min = -Math.floor(side / 2),
    max = min + side
  return frontierOf(explored).filter(({ x, z }) => x >= min && z >= min && x < max && z < max)
}
export function titleState(
  plot: { owner?: string; discoverer?: string; sale: boolean; until: number },
  block: number,
  account?: string,
) {
  if (plot.owner) return plot.owner === account ? 'mine' : 'owned'
  if (!plot.sale) return 'public'
  if (block >= plot.until) return 'available'
  return account && account === plot.discoverer ? 'priority' : 'reserved'
}
export * from './frontier.js'
export * from './reveal.js'
export * from './terrain5.js'
