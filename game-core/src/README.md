# Offline game logic

[index.ts](index.ts) exports the public algorithms. [frontier.ts](frontier.ts) uses Protocol's plot identifiers and directions to find least-cost routes, preview travel fees, and estimate refunds. [Blueprints](blueprints/README.md) handle structure data independently of rendering.

[Game Core](../README.md) · [Contributor instructions](../../AGENTS.md)

Use `surfaceFee` for immutable v1 travel weights. The older `entryFee` estimates from elevation alone. Pass the revealed IDs and masked frontier into `surveyChoices`, then pass the result and up to ten unique targets to `planRoute`. Planning checks that every component touches the same landing. The caller must enforce the chain's step limit and verify the quote before signing.

An optional fifth argument to `planRoute` lists ordered revealed waypoints. Repeated entries are charged each time.

[Purchase routes](frontier.ts) track step count and visited targets, including a target at the start. [Reveal replay](reveal.ts) advances one history in stable cell order with shared corners, water, climate, ecology and original stock. It needs confirmed draws and has no chain dependency.

`surveyChoices` extends only through selected shared-edge cells from the supplied frontier, without requiring the central grid to be full. `surfaceFee(surface, base)` accepts a nonnegative multiple of ten in native base units. Zero-cost known cells remain traversable; no fee makes an unknown cell traversable. The caller checks whether a transaction with that total is permitted.
