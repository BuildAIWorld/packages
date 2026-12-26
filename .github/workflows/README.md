# Checks

[ci.yml](ci.yml) runs npm ci and npm test on Node.js 24. Package checks install both archives in a temporary consumer. This workflow cannot publish packages.

## Trusted publishing

[Publish npm](publish.yml) accepts stable release tags such as protocol-v0.2.1 and game-core-v0.3.1. Select Run workflow on main with the exact proposed tag for a read-only rehearsal. [Package verification](../release.mjs) checks the manifest, allowed files, SHA-512, installation, runtime and declarations. Only an authorized administrator may create an immutable release tag after verification. Branch updates and manual runs cannot publish.

Bind the package to BuildAIWorld/packages and publish.yml on npm with direct publish permission. The publish job has no checkout or npm token. It checks the archived bytes and uses OIDC. A separate job verifies the public registry. If the registry is slow, inspect the exact version before retrying. Never move the tag or publish different bytes under an existing version.
