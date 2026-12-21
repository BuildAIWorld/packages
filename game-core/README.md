# @myaiworld/game-core

Offline world calculations for My AI World. This ESM package uses @myaiworld/protocol for shared types and grid conventions. Applications supply explored cells, rules and prices.

~~~js
import { frontierOf } from '@myaiworld/game-core'

const frontier = frontierOf([{ x: 0, z: 0 }])
console.log(frontier.length) // 4 edge-adjacent cells
~~~

Use local calculations to plan actions. Final ownership, transaction permissions and settlement are validated separately on chain.

[Source and tests](https://github.com/BuildAIWorld/packages/tree/main/game-core) · [License](LICENSE)
