# Protocol tests

[Grid tests](plotAddress.test.ts) cover all 65,536 central coordinates on Grid 2 and the full 40-bit key range, outer limits, signed region and chunk seams, prefixes, foreign worlds and invalid characters.

Run `npm test` from the repository root to verify fixed byte vectors, invalid input, boundary cases, and round trips. [Game Core](../../game-core/test/README.md) tests route selection and fees.

[Protocol](../README.md) · [Contributor instructions](../../AGENTS.md)
