# 0006 — Free models and searchable model picker

Status: verified
Milestone: M1
Covers: `PRODUCT.md`, `docs/01-usage.md`, `docs/02-model.md`, `docs/03-ui.md`, `docs/04-api.md`, `docs/05-build.md`
Next step: Slice complete; free models (Go + Zen) and the searchable model combobox ship in `extension/` and `preview.html`.

## Goal

User request (23 Dec 2026): the free models were missing from the catalog, and the model picker should become a custom combobox so a long list stays manageable and searchable.

## Scope

- Catalog: merge OpenCode Go chat-completions models with the free OpenCode Zen chat-completions models; mark free entries; carry a per-model `baseUrl`; catalog `version` 2.
- Background: route each request to the model's base URL; detect `FreeUsageLimitError` → `FREE_LIMIT`; suffix free models in the card meta with ` · Free`; the Zen fetch is best effort and never hides the Go catalog.
- Popup: replace the native `<select>` with a custom searchable combobox (trigger with Free tag and chevron; panel with search field, clear button, `Free` and `OpenCode Go` groups with counts, scrollable options, check on the selected one, empty state, keyboard navigation, outside click).
- Preview page: mirror the combobox in the popup mock, update copy and the hero model count.
- Docs folded back into the owning documents.

## Out of scope

- Responses and Messages API support, paid Zen-only models, direct OpenAI and Claude providers (pending 0002 / 0003).
- Version bump: manifest stays 0.1.0 (MINOR / MAJOR need explicit user confirmation).

## Contract delta

- Catalog entries gain `free` and `baseUrl`; the catalog gains `version: 2`; total is 29 models, 10 free (2 Go + 8 Zen).
- Free Zen models are requested at `ZEN_BASE`; Go models stay on `API_BASE`.
- New error code `FREE_LIMIT` with title `Free limit reached` and message `Free model limit reached. Pick an OpenCode Go model or try again later.`
- The model picker is a custom combobox with its own copy and states (owned by `docs/03-ui.md`).

Folded into `PRODUCT.md`, `docs/01-usage.md`, `docs/02-model.md`, `docs/03-ui.md`, `docs/04-api.md`, `docs/05-build.md`.

## Approach

- `fetchCatalog` fetches Go (required) and Zen (best effort), keeps `chat-completions` entries, marks price-0 models as `free`, reads each entry's `api["chat-completions"].base_url` (validated to https://opencode.ai) as `baseUrl`, and merges by id with Go first.
- `runTranslation` posts to `{baseUrl}/chat/completions`; `describeHttpError` maps `FreeUsageLimitError` / "free usage limit" to `FREE_LIMIT`; the content script maps it to the card error title.
- Popup combobox renders from `catalog.models` grouped by `free`; filtering matches name + id; keyboard navigation uses an active option and `aria-activedescendant`; selecting reuses the effort normalization.
- Preview mock mirrors the combobox and its groups so the showcase matches the real popup.

## Tasks

- [x] T1 Catalog merge, free detection, per-model base URL and versioned catalog.
- [x] T2 Background routing, FREE_LIMIT error mapping and content error title.
- [x] T3 Popup combobox markup, CSS and JS.
- [x] T4 Preview mock combobox, notes and hero fact.
- [x] T5 Docs, index, coverage and audit.

## Verification

- Live popup E2E (Chromium with the unpacked extension and the real key): 29 models; combobox groups `Free:10` and `OpenCode Go:19`; searching "free" filters; keyboard pick of DeepSeek V4.1 Flash 1214 Free updates the trigger, Free tag and efforts; selecting Kimi K3.1 Pro and changing effort/language/pill persists across reload; stored catalog is version 2 with both base URLs; Escape closes and refocuses the trigger; the empty-search state shows `No models match your search.`
- Live content E2E: paid Go flow (translate, replace, undo, copy-only, French switch) still passes; requesting `deepseek-v4.1-flash-free` reaches Zen and shows `Free limit reached` (the test account had hit the free usage limit at verification time) instead of a generic error.
- Preview QA at 1280 px and 390 px: combobox opens, groups, search, free-model selection and effort rows behave; no overflow, no console errors. Popup mock QA passes all model/effort transitions.
- `node --check` on all extension scripts; `node scripts/spec-audit.mjs --strict`.

## Findings

- The OpenCode Go key is accepted by the Zen catalog endpoint (`https://opencode.ai/inference/openai/v1/models`: 118 models, 11 free entries, 8 of them chat-completions), but the Go endpoint rejects Zen free ids ("isn't included in OpenCode Go"); free models must be routed to the Zen base URL.
- Calling a free Zen model with the Go key returned `FreeUsageLimitError` ("Free usage limit reached") on the test account during verification: the model stays listed and selectable, and the card surfaces `Free limit reached` recommending an OpenCode Go model.
- Go's two zero-price chat models are `iceman-contributor-free` and `beam-contributor`; the others are paid per use.
- Cached catalogs from the previous shape (no version / free / baseUrl) would hide the free models for up to 12 h, so `CATALOG_VERSION = 2` invalidates them.
- The scrollable list inside the max-height flex panel needs `flex: 1 1 auto; min-height: 0` on `.combo-list` (and the same in the preview mock), otherwise the list overflows instead of scrolling.
