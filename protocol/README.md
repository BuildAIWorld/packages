# @myaiworld/protocol

Shared TypeScript types, stable world coordinates and route encoding for My AI World. This ESM package does not open network connections, choose routes or submit transactions.

~~~js
import { worldId, encodeRoute, replayRoute } from '@myaiworld/protocol'

const path = [worldId(127, 0), worldId(128, 0)]
const { start, steps, packed } = encodeRoute(path)
const cells = replayRoute(start, steps, packed)
~~~

The example crosses the initial map boundary. Routes must use adjacent cells. Invalid coordinates and malformed encodings throw errors.

[Source and tests](https://github.com/BuildAIWorld/packages/tree/main/protocol) · [License](LICENSE)
