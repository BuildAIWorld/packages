# Data types and encodings

[Coordinate bounds](coordinates.ts) are shared by wire keys and [display codes](plotAddress.ts). Each axis spans −524288 to 524287. Interleave the high bits of x and z first. Keep leading zeros and bind external addresses to the genesis and root hashes. No geodetic projection is involved.

[index.ts](index.ts) exports the shared protocol. [worldGrid.ts](worldGrid.ts) converts coordinates, plot IDs, and masks. [route.ts](route.ts) encodes and decodes a route the caller has already selected. Grid 2 uses a 40-bit row-major key with two biased 20-bit axes. Zero is the lower corner. Reject non-integer and out-of-range values. Display codes are independent of key order.

[Protocol](../README.md) · [Contributor instructions](../../AGENTS.md)
