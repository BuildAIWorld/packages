# My AI World packages

Two independently versioned ESM packages for browser and Node.js applications. Both include TypeScript declarations. They work offline without a wallet, a running chain or a game server.

| Package | Responsibility |
| --- | --- |
| [@myaiworld/protocol](protocol/README.md) | Shared types, world coordinates, neighbor masks and route encoding |
| [@myaiworld/game-core](game-core/README.md) | Route planning, fee previews, frontier selection and building blueprints |

## Build and verify

Use Node.js 24 and npm from this repository root.

~~~sh
npm ci
npm test
npm run pack:all
~~~

The build compiles protocol before game-core. Tests cover the source and [install both archives](check-packages.mjs) into a clean project to verify the ESM and TypeScript entry points. The two generated .tgz files can be installed together with npm install in another project. No registry login is needed for these checks.

## Package maintenance

The workspace root is private. Each child package owns its version and public distribution settings. Keep game-core pinned to the protocol version it was tested with. For a protocol update, build and test that version before changing its consumers. A standalone game-core release can keep the same protocol dependency.

Run npm publish --dry-run from a built package directory to inspect the proposed release. Verify scope access and the intended versions before publishing protocol, then game-core. [CI](.github/workflows/README.md) only checks packages. Never commit registry tokens.

Shared data contracts belong in protocol. Offline calculations belong in game-core. Neither module accesses wallets, networks, renderers or chain SDKs.

[License](LICENSE) · GPL-3.0-or-later WITH Classpath-exception-2.0
