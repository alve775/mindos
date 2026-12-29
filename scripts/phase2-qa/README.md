# Phase 2 Browser QA Regression Suite

Repeatable real-Chromium regression tests against the actual Next.js production build (`next start`, never `next dev`) with a self-contained local Neon HTTP preload + mock control server.

## Files

- `neon-http-preload.cjs` — test-only Node preload loaded via `NODE_OPTIONS=--require` on the `next start` child process to redirect synthetic `qa-neon-auth.local` and `qa-neon-db.local` fetch traffic to the local mock server. No production code edits or live credentials.
- `mock-neon-server.mjs` — in-memory Neon Auth + Neon Serverless SQL HTTP mock with deterministic operation gates (`insert`/`update`/`delete`/`list`), multi-account synthetic users (`QA_USER`, `QA_USER_B`), DB outage (`503`) injection, and auth refresh `Set-Cookie` simulation.
- `run.mjs` — Playwright Chromium test runner covering scenarios `1a`/`1b` (slow create disables `New entry` and entry list mid-save; post-completion use avoids overwrite), `1c`/`1d` (gated failing save/delete blocks draft replacement, preserves typing, keeps failure visible and text retained), `1e`/`1f` (stuck save/delete unlocks after 15s via targeted timer shim with unknown-outcome message, retains text, intentionally confirms switching after unlock, ignores late completion on different draft), `2`, `3`, `3b` (outage recovery retry), `4`, `5`, `6a`, `6b`, `6c`, `7` (dirty draft in A + session switch to synthetic B + B refresh `Set-Cookie` real RSC rerender -> read-only copyable A draft, no A saved entries, no saving into B, explicit reload opens B clean), `8a`/`8b`/`8c`/`8d` (unsaved text confirmation on `New entry` and opening an existing entry in demo, browser-only, account desktop, and account mobile journals: cancel retains dirty text & selection, confirm discards, clean switches do not prompt), bounded DB gate waits, and browser-storage privacy checks.

## Running

Ensure an existing production build is present in `.next/` and Playwright is installed (e.g. cached offline in `output/qa`):

```sh
PATH="$HOME/.nvm/versions/node/v22.23.2/bin:$PATH" \
  npm install --prefix output/qa --offline --no-save playwright@1.66.0-alpha-2026-12-10

"$HOME/.nvm/versions/node/v22.23.2/bin/node" scripts/phase2-qa/run.mjs
```
