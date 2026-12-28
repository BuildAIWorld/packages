# @myaiworld/protocol

[Grid addresses](src/plotAddress.ts) use eight lowercase characters. `plotPoint(plotCode(x, z))` returns the original coordinates. `plotLocation(x, z)` returns the 1024-cell region, 64-cell chunk and row-major offset. For links across worlds, use `plotAddress({ genesis, root }, x, z)` and `resolvePlotAddress(expectedWorld, address)`. An address says nothing about discovery or ownership. Routes use Grid 2 worldId. Do not mix stored keys from other grids or worlds.

Shared TypeScript types, stable world coordinates and route encoding for My AI World. This ESM package does not open network connections, choose routes or submit transactions.

~~~js
import { worldId, encodeRoute, replayRoute } from '@myaiworld/protocol'

const path = [worldId(127, 0), worldId(128, 0)]
const { start, steps, packed } = encodeRoute(path)
const cells = replayRoute(start, steps, packed)
~~~

The example crosses the initial map boundary. Routes must use adjacent cells. Invalid coordinates and malformed encodings throw errors.

[Source and tests](https://github.com/BuildAIWorld/packages/tree/main/protocol) · [License](LICENSE)
