# Algorithm tests

Offline fixtures check route optimality, traversal costs, boundaries, and blueprint interpretation. Run `npm test` from the repository root. No chain node, wallet, or browser is required.

[Game Core](../README.md) · [Contributor instructions](../../AGENTS.md)

[Frontier](frontier.test.ts) compares shortest paths with exhaustive enumeration and checks connected surveys, branched selections, surface pricing and partial settlement.

The frontier suite also exercises revisits, bounded purchase routes against exhaustive walks, eight targets with large identifiers, twelve-target exact tours, 1024-target route validation, 256- and 4096-step journeys, twenty-cell surveys, caller-supplied limits, legacy defaults and sealed batches with shared edges, stock conservation and duplicate rejection.

[Frontier tests](frontier.test.ts) exercise early expansion across the central seam and non-default or zero entry fees. Unknown cells remain excluded even on a free route.

[Terrain 5](terrain5.test.ts) checks historical origin parity, atomic rejection,
batch ordering, seam and river continuity, varied futures and stock conservation.
