# Shared test data

Both apps and `packages/core` test against these files, so they can't drift apart. Everything here is invented.

| File               | Use                                                                                                                 |
| ------------------ | ------------------------------------------------------------------------------------------------------------------- |
| `hashes.json`      | Contents to hash: `text` repeated `times` times, as UTF-8, with the expected SHA-256                                |
| `reports/*.ndjson` | Decompressed reports. `valid*` must be accepted, and the others refused with the problem in `reports/expected.json` |
| `comparison.json`  | A phone scan, a computer scan, and the expected result for each phone file                                          |
