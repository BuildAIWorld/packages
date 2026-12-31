# Algorithm tests

Run `npm test` from packages for [priority and ownership](wilderness.test.ts) and [terrain and stock conservation](terrain7.test.ts), including the exact opening block.

Offline fixtures check route optimality, traversal costs, boundaries, and blueprint interpretation. Run `npm test` from the repository root. No chain node, wallet, or browser is required.

[Game Core](../README.md) · [Contributor instructions](../../AGENTS.md)

[Frontier](frontier.test.ts) compares shortest paths with exhaustive enumeration and checks connected surveys, branched selections, surface pricing and partial settlement.

The frontier suite also exercises revisits, bounded purchase routes against exhaustive walks, eight targets with large identifiers, twelve-target exact tours, 1024-target route validation, 256- and 4096-step journeys, twenty-cell surveys, caller-supplied limits, legacy defaults and sealed batches with shared edges, stock conservation and duplicate rejection.

[Frontier tests](frontier.test.ts) exercise early expansion across the central seam and non-default or zero entry fees. Unknown cells remain excluded even on a free route.

[Terrain 7](terrain7.test.ts) checks origin constraints, atomic rejection,
batch ordering, seam and river continuity, varied futures and stock conservation.
Its nine-site fixture holds slot samples fixed across translations, varies the
ring samples and checks the full center records. After rejecting a disconnected
column, the adjacent eight-cell survey must match a fresh replay in reverse order.
