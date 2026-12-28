# My AI World · TypeScript Packages

[![Packages CI](https://github.com/BuildAIWorld/packages/actions/workflows/ci.yml/badge.svg)](https://github.com/BuildAIWorld/packages/actions/workflows/ci.yml)
[Protocol on npm](https://www.npmjs.com/package/@myaiworld/protocol) · [Game Core on npm](https://www.npmjs.com/package/@myaiworld/game-core) · [License](#license)

Encode a route, find the next cells to explore, or preview a journey's cost before asking a player to sign. These two ESM packages run in browsers and Node.js, include TypeScript declarations, and work without a wallet, RPC endpoint, or game server.

## Quick start

Install both packages to use the grid and the exploration algorithm together.

```sh
npm install @myaiworld/protocol @myaiworld/game-core
```

Save this as `frontier.mjs` and run `node frontier.mjs`.

```js
import { worldId, worldPoint } from '@myaiworld/protocol'
import { frontierOf } from '@myaiworld/game-core'

const birthplace = worldPoint(worldId(0, 0))
const candidates = frontierOf([birthplace])
console.log(candidates.length) // 4
```

A single explored plot has four neighbors that share an edge. The result is a local preview. The chain checks the player's permissions, the current world state, and any payment when it receives an action.

## Choose a package

| Package | Use it for | Boundary |
| --- | --- | --- |
| [`@myaiworld/protocol`](protocol/README.md) | Types, coordinate conversion, display addresses, neighbor masks, route encoding and replay | Defines how data is represented. It does not choose a route. |
| [`@myaiworld/game-core`](game-core/README.md) | Pathfinding, exploration frontiers, price previews, building blueprints | Calculates results from the supplied state and rules. It never submits a transaction. |

Use Protocol alone for a decoder or data adapter. Game Core installs its tested Protocol version as a dependency. Neither package imports a renderer, wallet, or chain SDK.

## Build and test from source

Use **Node.js 24** and npm. The workspace root is private to npm. The two packages are published separately.

```sh
git clone https://github.com/BuildAIWorld/packages.git
cd packages
npm ci
npm test
```

The test script builds Protocol before Game Core, type-checks the tests, and runs both suites. The [consumer check](check-packages.mjs) installs both packed archives into an empty project offline and verifies the JavaScript and TypeScript entry points. No registry login is required.

## Contributing

- For encoding changes, include round-trip and invalid-input cases in the [protocol tests](protocol/test/README.md).
- For algorithm changes, supply a reproducible input and expected result in the [game-core tests](game-core/test/README.md).
- Run `npm run pack:all` to inspect both archives. Keep Game Core pinned to the Protocol version it was tested against. Release Protocol first if the dependency changes.

[CI](.github/workflows/ci.yml) verifies packages without publishing them. Use [trusted publishing](.github/workflows/README.md#trusted-publishing) for a read-only rehearsal and authorized release. Verify Protocol on npm before releasing its dependent Game Core. Keep registry credentials out of Git.

## License

[GNU GPL v3.0 or later with the Classpath exception 2.0](LICENSE)

`SPDX-License-Identifier: GPL-3.0-or-later WITH Classpath-exception-2.0`
