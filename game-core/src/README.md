# Offline game logic

[Terrain 8](terrain8.ts) computes the original surface and resources independently of ownership. Original stock is determined locally from the surface and draw. [Title state](index.ts) requires a deadline and optional owner and discoverer. No terrain class restricts first purchase.

[index.ts](index.ts) exports the public algorithms. [frontier.ts](frontier.ts) uses Protocol's plot identifiers and directions to find least-cost routes, preview travel fees, and estimate refunds. [Blueprints](blueprints/README.md) handle structure data independently of rendering.

[Game Core](../README.md) · [Contributor instructions](../../AGENTS.md)

Use `surfaceFee` for immutable v1 travel weights. The older `entryFee` estimates from elevation alone. Pass the revealed IDs and masked frontier into `surveyChoices`, then pass the result and unique targets in `{ targets, limit }` using the available survey allowance (0–20, default 10) to `planRoute`. Planning checks that every component touches the same landing. The caller must enforce the chain's step limit and verify the quote before signing.

An optional fifth argument to `planRoute` lists ordered revealed waypoints. Repeated entries are charged each time.

[Purchase routes](frontier.ts) use a fifth argument for the order limit (0–1024, default 4). Nonempty selections must fit. Above twelve targets the caller must provide a route for linear validation. Without a route, bounded search keeps nondominated fare and length pairs per cell and then per target subset and endpoint. Only target indices use bit masks. Starting on a target counts as a visit. Repeated entries incur the full fee. Use the original order limit for receipt estimates in `travelBreakdown`. [Terrain replay](terrain8.ts) advances one history in stable cell order with shared corners, water, climate, ecology and original stock. It needs confirmed draws and has no chain dependency.

`surveyChoices` extends only through selected shared-edge cells from the supplied frontier, without requiring the central grid to be full. `surfaceFee(surface, base)` accepts a nonnegative multiple of ten in native base units. Zero-cost known cells remain traversable; no fee makes an unknown cell traversable. The caller checks whether a transaction with that total is permitted.

[Terrain 8](terrain8.ts) initializes 1–9 time-only centers in slot order, then edge and corner layers and extends the fixed vertex field
with a synchronous solver. It requires the complete award set for a round
(up to 64 connected or separately anchored cells). Returned landforms include
corner drift and water flow. Kinds 0–6 indicate dry, sea, inlet pool, spring,
blocked lake, enclosed lake and river. Levels are decimetres, side order
is west, east, north, south. Unknown terrain is never synthesized on read.
