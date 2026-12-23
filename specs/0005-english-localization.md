# 0005 — English repository and UI copy

Status: verified
Milestone: M1
Covers: `PRODUCT.md`, `docs/01-usage.md`, `docs/02-model.md`, `docs/03-ui.md`, `docs/04-api.md`, `docs/05-build.md`
Next step: Slice complete; repository, README, preview page and extension UI are in English.

## Goal

Remove Italian from everything published in the repository: README, preview page, extension UI copy and the docs that quote it. The user's instruction (23 Dec 2026): published things are always in English.

## Scope

- README rewritten in English; the repository language policy in `AGENTS.md` and `docs/05-build.md` now says everything is in English.
- Extension UI copy translated: popup (onboarding + settings), selection pill, card states, action buttons, error titles, flash messages; manifest name/description/command title; language option labels and effort labels/hints in `shared.js`; background error messages and context-menu title.
- `preview.html` translated to English (mock popup, four-step demo, details, palette names); the demo post keeps its Italian source text on purpose because translating it is the demo.
- Truth docs updated to quote the English copy: `PRODUCT.md`, `docs/01-usage.md`, `docs/02-model.md`, `docs/03-ui.md`, `docs/04-api.md`, `docs/05-build.md`; `AGENTS.md` language rule.

## Out of scope

- Shelve's own UI copy (separate repository; its README was translated there in the same round).
- Extra locales or runtime locale switching. The UI is single-language: English.
- Changes to behavior, layout, ids, CSS classes, storage keys or provider values.

## Contract delta

User-visible copy changes to English: manifest name is now `Verso — Translate & Replace` (short name `Verso`); context menu is `Translate with Verso`; pill reads `Translate`; card buttons are `Copy`, `Replace`, `Undo`, `Retry`; applied state is `Text replaced`; loading meta is `Translating…`; effort labels are `Off`, `Minimal`, `Fast`, `Balanced`, `Precise`, `Thorough`, `Max`; `LANGUAGES` entries expose `{ code, native, label }` (English label) instead of `{ code, native, it }`; background error messages and popup statuses are English. Folded into `docs/01-usage.md`, `docs/02-model.md`, `docs/03-ui.md`, `docs/04-api.md`, `docs/05-build.md`, `AGENTS.md`.

## Approach

- Replace user-visible strings in place in `manifest.json`, `shared.js`, `background.js`, `content.js`, `popup.html`, `popup.js`; keep ids, classes, data-act values and settings keys unchanged.
- Rebuild `preview.html` from its parts with English mock labels.
- Re-run popup mock QA, preview QA and the live E2E flows against the real API with the new English labels; update the docs copy tables.

## Tasks

- [x] T1 English README and repository language policy (`AGENTS.md`, `docs/05-build.md`).
- [x] T2 Extension copy English: manifest, shared, background, content, popup.
- [x] T3 `preview.html` English.
- [x] T4 Docs copy quotes updated and audited.

## Verification

- `node --check` on all extension scripts and `node scripts/spec-audit.mjs --strict` pass.
- Popup mock QA and preview QA pass (no console errors, no horizontal overflow at 1280 px and 390 px).
- Live E2E (real OpenCode Go API): contenteditable and textarea replace + undo, static copy-only and French language switch, Escape close, missing key → `Missing API key`; real popup E2E: onboarding, 21 models, effort labels `Fast / Precise / Max`, invalid key → `Check key`.
- Grep confirms no Italian strings left in `extension/`, `preview.html`, `README.md` or the truth docs, except the Italian demo source text in `preview.html`.

## Findings

- `LANGUAGES[].it` was both a field name and the Italian option label; renaming it to `label` kept `native` for card/menu display and gives the popup readable options (`Italian · Italiano`).
- Effort labels are short English adjectives while provider effort values (`low`, `high`, `max`, …) stay untouched.
- The preview's demo post stays Italian: it shows the Italian → English flow the extension is built for.
- Spec 0001 stays frozen and still quotes the v0.1 Italian copy; the English copy is owned by this spec and the truth docs.
