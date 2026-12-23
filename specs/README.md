# Specs — the work

**`PRODUCT.md` and `docs/` are truth. `specs/` is the work to get there.**

`PRODUCT.md` and `docs/01-usage.md` … `docs/05-build.md` describe what is true about Verso and never repeat each other. A spec is a **vertical slice of work**: it links the truth it implements, and records only what the truth does not say — this slice's scope, contract deltas, implementation approach, tasks, verification, findings.

## Rules

1. **One spec per increment, written when the increment starts.** Future increments exist here only as `pending` rows in the index. No spec is written for a later increment before the previous one closes.
2. **Specs never restate truth.** They cite the owning document and section; if a fact belongs to a doc, the spec links to it.
3. **Only the current spec is `approved` or `doing`.** One active spec at a time. Status lifecycle: `draft → approved → doing → verified` (or `dropped` with a reason).
4. **Findings are append-only during work.** What was learned, what the docs must say instead goes under `Findings` while the spec is `doing`.
5. **Fold back before closing.** Any durable fact (behavior, schema, UI copy, flags, versions) is updated in the owning document in the same commit as the work; then the spec is set to `verified` and frozen. A verified spec is history and is not edited again.
6. **Contract delta is explicit.** If nothing changes in the contracts, the spec says `None`. If something changes, the owning doc is updated at fold-back.
7. **ADR only for hard-to-reverse decisions.** A choice that is expensive to undo goes to `docs/adr/NNNN-slug.md`; everything else stays in the spec.
8. **Everything in specs is English**, like the rest of the repository.

## Index

| Spec | Status | Milestone | Covers |
|---|---|---|---|
| [0001-v01-opencode-go-extension.md](0001-v01-opencode-go-extension.md) | verified | M0 | `docs/01-usage.md`, `docs/02-model.md`, `docs/03-ui.md`, `docs/04-api.md`, `docs/05-build.md`, `docs/adr/0001-direct-provider-api-byok.md` |
| 0002-openai-provider.md | pending | M1 | `docs/04-api.md` (planned providers), `docs/03-ui.md` (settings), `docs/02-model.md` (settings) |
| 0003-claude-provider.md | pending | M1 | `docs/04-api.md` (planned providers), `docs/03-ui.md` (settings), `docs/02-model.md` (settings) |
| 0004-chrome-web-store.md | pending | M2 | `docs/05-build.md` (distribution) |
| [0005-english-localization.md](0005-english-localization.md) | verified | M1 | `docs/01-usage.md`, `docs/02-model.md`, `docs/03-ui.md`, `docs/04-api.md`, `docs/05-build.md` |
| [0006-free-models-searchable-picker.md](0006-free-models-searchable-picker.md) | verified | M1 | `docs/01-usage.md`, `docs/02-model.md`, `docs/03-ui.md`, `docs/04-api.md`, `docs/05-build.md`, `PRODUCT.md` |
| [0007-selection-anchoring-at-caret.md](0007-selection-anchoring-at-caret.md) | verified | M1 | `docs/01-usage.md` |

Pending rows become files when their milestone starts. The index is the thread: status here and `Next step` in the active spec say what happens next.

## Current state (23 Dec 2026)

v0.1.0 is built, verified and documented; spec 0001 is frozen history. Spec 0005 is built and verified: the repository, preview page and extension UI are in English. Spec 0006 is built and verified: the catalog merges the free OpenCode Zen models (29 models, 10 free) and the model picker is a searchable combobox. Spec 0007 is built and verified: the pill and card anchor at the selection caret instead of the range bounding box. No spec is active. Next planned increments, in order: 0002 OpenAI provider and 0003 Claude provider (recorded requirement: Verso must be compatible with OpenAI and Anthropic Claude as well as OpenCode Go), then 0004 Chrome Web Store publication — postponed until the developer-account fee is paid.

## Coverage map (truth → specs)

| Truth | Covered by |
|---|---|
| `PRODUCT.md` (what, why, scope, principles, signals, risks) | 0001 (verified) |
| `docs/01-usage.md` (triggers, card states, replace/undo/copy, limits, card copy) | 0001 (verified) |
| `docs/02-model.md` (settings, catalog cache, effort resolution, languages) | 0001 (verified); provider field in settings — 0002, 0003 (pending) |
| `docs/03-ui.md` (brand, tokens, popup surfaces and copy, preview page) | 0001 (verified); provider selection in settings — 0002, 0003 (pending) |
| `docs/04-api.md` (OpenCode Go provider, catalog, prompt, streaming, error mapping) | 0001 (verified); planned providers OpenAI and Claude — 0002, 0003 (pending) |
| `docs/05-build.md` (stack, layout, checks, versioning) | 0001 (verified); distribution — 0004 (pending) |
| `docs/adr/0001-direct-provider-api-byok.md` | 0001 (verified) |
| UI and repository language: English copy across extension, preview, README and docs (`docs/03-ui.md`) | 0005 (verified) |
| Free models, searchable model combobox and per-model provider base URL (`docs/02-model.md`, `docs/03-ui.md`, `docs/04-api.md`) | 0006 (verified) |
| Pill and card anchoring at the selection caret (`docs/01-usage.md`) | 0007 (verified) |

A section of truth with no spec in this table is either not yet planned or a gap: add it to the right spec before closing that spec.

## Template

Copy [TEMPLATE.md](TEMPLATE.md) to `NNNN-slug.md`, fill it, add a row to the index.
