# vendor/

Third-party packages that are installed from a file in this repository
instead of from the npm registry.

## xlsx-0.20.3.tgz

SheetJS Community Edition, used by `plugins/importer-excel` (and by the e2e
specs that build a workbook to upload).

- **Why it is not on npm.** SheetJS stopped publishing to the registry at
  0.18.5, which carries two published advisories (a ReDoS fixed in 0.19.3 and
  a prototype pollution fixed in 0.20.2). Patched releases are distributed
  only from `https://cdn.sheetjs.com/`.
- **Why it is vendored rather than installed by URL.** pnpm records no
  integrity hash for a URL tarball, so every fresh install would trust
  whatever that host serves on the day, and would fail whenever it is down.
  A file in the repository is hashed in `pnpm-lock.yaml` and needs no
  third-party server at install time. The Dockerfiles copy this directory
  before `pnpm fetch` for the same reason.
- **Provenance.** Downloaded from
  `https://cdn.sheetjs.com/xlsx-0.20.3/xlsx-0.20.3.tgz` (Apache-2.0, no
  runtime dependencies, no install scripts).
  `sha256 8dc73fc3b00203e72d176e85b50938627c7b086e607c682e8d3c22c02bb99fe8`
- **Updating.** `pnpm audit` cannot see this package, so it will not tell you
  about a new advisory. Check https://cdn.sheetjs.com/ and the SheetJS
  changelog when you touch the importer, and when you do, replace the file,
  update the version in the two `package.json` files
  (`plugins/importer-excel`, `tests/e2e`), and the hash above.
