# @myaiworld/game-core

`titleState(plot, block, account)` checks ownership first, then discovery priority. Every unowned cell becomes available at its deadline. As of 0.8.0, terrain results omit `sale` and title state no longer returns `public`. Handle `available` for open sales and gathering. Continue to check remaining stock and permissions before sending an action.

Offline world calculations for My AI World. This ESM package uses @myaiworld/protocol for shared types and grid conventions. Applications supply explored cells, rules and prices.

~~~js
import { frontierOf } from '@myaiworld/game-core'

const frontier = frontierOf([{ x: 0, z: 0 }])
console.log(frontier.length) // 4 edge-adjacent cells
~~~

Use local calculations to plan actions. Final ownership, transaction permissions and settlement are validated separately on chain.

[Source and tests](https://github.com/BuildAIWorld/packages/tree/main/game-core) · [License](LICENSE)

Use `planPurchase(map, start, targets, steps, targetLimit)` with distinct targets. For up to `exactPurchaseLimit` (12) targets it minimizes fare then step count within the supplied limit (up to 4096). Larger orders require a sixth argument, an explicit path including the start. The quote checks adjacency, all visits, destination and budget without claiming optimality. Pass the current order limit (up to 1024) and use `{ targets, limit }` for surveys (up to twenty). Omitting those limits retains four and ten respectively. Pass the original survey limit as the fifth argument to `travelBreakdown`.

`replayTerrain8(centers)` replays Grid 2 surface 8. Call `batch(draws, true)`
once with the complete origin set and then `batch(draws)` with each sealed
award set in order. Keys are numeric world IDs and values are verified
32-byte draws. Supply one ordered center at (0,0) or up to nine independent sites with Chebyshev distance at least four. The caller binds the center draws to slot numbers and ring draws to coordinates. The library performs no network or signature checks.
`generated()` returns a copy of cumulative wood and ore generated since the first center. The 400,000,000-cell limit includes genesis. Historical totals never affect a new draw.
