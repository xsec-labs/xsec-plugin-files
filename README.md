# com.xsec.workspace.files

This is the public source repository for `com.xsec.workspace.files`. It was materialized from
the immutable signed XSEC Marketplace release during the first-party source
migration. Develop on `beta`; merge reviewed, tested changes to `main` for the
Stable source line.

Marketplace artifacts, release indexes, signatures, and Factory adoption proof
remain in [xsec-labs/xsec-plugins](https://github.com/xsec-labs/xsec-plugins).
This source repository never stores Factory credentials or KMS material.

Source repository: <https://github.com/xsec-labs/xsec-plugin-files>

## Development

Desktop loads the signed `single-esm` entrypoint at
`com.xsec.desktop/frontend/index.js`. The readable source lives in
`frontend-src/`: open files as tabs under a path bar, preview code, Markdown and
images, browse and filter the project tree, create, rename, trash, copy paths,
open in another program, and add paths or line comments to the Composer. The
Factory packages this repository root directly.

Run `pnpm install` followed by `pnpm run check` before publishing. The check
bundles the frontend, verifies the manifest RPC contract and keeps the checked-in
frontend artifact current. `node tests/frontend-ui/run.mjs` drives the built
frontend in headless Chrome (`CHROME_BIN` picks the binary).

Version `3.0.0` requires Desktop Plugin API `2.7.0`. Merging a version bump to
`main` publishes it, so merge only after a Desktop release that contains that
API version.
