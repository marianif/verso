# AGENTS.md — Verso

Project notes for coding agents working in this repository.

- Product: **Verso**, a Chromium MV3 translation extension for Brave/Chrome. BYOK OpenCode Go, default target English. Version lives in `extension/manifest.json`.
- Code, comments, docs and specs are in English. README and user-visible UI copy are in Italian (the product is Italian-first).
- Never write the API key into repo files; tests read `~/.local/share/opencode/auth.json` at runtime only and never log it.
- The store publication is tracked as pending spec row 0004; do not submit anything to the Chrome Web Store without the user's explicit go-ahead.

## Reading the docs

One fact, one file:

| Topic | File |
|---|---|
| what/why/for whom/scope/principles/success signals/risks | [`PRODUCT.md`](PRODUCT.md) |
| in-page flows, triggers, card states, replace/undo/copy, limits, card copy | [`docs/01-usage.md`](docs/01-usage.md) |
| settings, storage shape, defaults, effort resolution, languages | [`docs/02-model.md`](docs/02-model.md) |
| brand, palette, typography, popup surfaces and copy, preview page | [`docs/03-ui.md`](docs/03-ui.md) |
| provider, catalog, prompt, streaming, error mapping, planned providers | [`docs/04-api.md`](docs/04-api.md) |
| stack, layout, loading, checks, versioning, distribution | [`docs/05-build.md`](docs/05-build.md) |
| why the service worker calls the provider directly (BYOK) | [`docs/adr/0001-direct-provider-api-byok.md`](docs/adr/0001-direct-provider-api-byok.md) |
| docs index and reading rules | [`docs/README.md`](docs/README.md) |
| specs: workflow, index, coverage, active slice | [`specs/README.md`](specs/README.md) |

Keep only the rows for files that exist. If a fact changes, update its owning document; the others link to it, never copy it.

## Spec-driven work (lean)

- **`PRODUCT.md` and `docs/` are truth, `specs/` is work.** Read `specs/README.md` for the rules, index and coverage map; start from the active spec or the first `pending` row.
- One spec per increment, written when the increment starts; later increments are `pending` rows in the index only. Only one spec is `approved` or `doing` at a time.
- Specs link truth (`Covers`) and never restate it. Contract deltas and approach live in the spec; tasks are checked off while working; `Findings` is append-only.
- Before closing a spec, fold every durable fact into the owning doc in the same commit, set the spec `verified`, update the index/coverage. A verified spec is frozen history: never edit it again.
- Hard-to-reverse choices go to `docs/adr/NNNN-slug.md`; nothing else needs an ADR.
- Everything in specs is English.

## Checks

```sh
for f in extension/shared.js extension/background.js extension/content.js extension/popup.js; do node --check "$f"; done
python3 -m json.tool extension/manifest.json > /dev/null
node scripts/spec-audit.mjs --strict
```

Load `extension/` unpacked in `brave://extensions` to try it. The extension is plain JavaScript with no build step.
