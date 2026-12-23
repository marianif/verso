# 0001 — v0.1 OpenCode Go translation extension

Status: verified
Milestone: M0
Covers: `docs/01-usage.md`, `docs/02-model.md`, `docs/03-ui.md`, `docs/04-api.md`, `docs/05-build.md`, `docs/adr/0001-direct-provider-api-byok.md`
Next step: Slice complete; v0.1.0 ships in `extension/` and the truth docs describe it.

## Goal

Ship the first usable Verso: select text anywhere, translate it through the user's OpenCode Go account with model and effort control, and replace the text in place with undo. This slice establishes the v0.1 truth in [`PRODUCT.md`](../PRODUCT.md) and `docs/`.

## Scope

- Chromium MV3 extension: manifest, service worker, content script in a closed shadow root, popup (onboarding + settings), icons.
- OpenCode Go provider: live catalog (21 chat-completions models), per-model effort, streaming translations, model + effort shown on the card, 25 target languages with English default.
- Triggers: selection pill (switchable), command `translate-selection` (⌥⇧T), context menu `Traduci con Verso`.
- Card: loading skeleton, streaming result, `Copia`, `Sostituisci` (replace in place), `Annulla` (undo), `Riprova`, per-card language switch, error states, keyboard Escape, click-outside/scroll/resize dismissal.
- In-place replacement on contenteditable, input and textarea; copy-only on static text.
- Brand (mark, palette, typography) and the standalone `preview.html` showcase with interactive popup mock and four-step demo.
- Lean Spec Kit bootstrap: `PRODUCT.md`, `docs/`, `specs/`, `AGENTS.md`, audit script and CI workflow.

## Out of scope

- Direct OpenAI provider (pending 0002) and Anthropic Claude provider (pending 0003).
- Chrome Web Store publication (pending 0004): needs the developer account and fee.
- Translation history, tone presets, extra language shortcuts, live X composer verification (see `docs/05-build.md`).

## Contract delta

None relative to the folded truth: this slice creates the v0.1 truth in `PRODUCT.md`, `docs/01-usage.md` … `docs/05-build.md` and ADR 0001.

## Approach

- Keep the extension dependency-free (classic scripts); share constants through `shared.js` loaded by worker, content script and popup.
- Background owns everything privileged: key, catalog fetch, SSE parsing, error mapping, triggers; page talks only over the `verso-translate` port.
- Content script renders a closed shadow-root overlay with constructable stylesheets and keeps focus/selection intact by preventing `mousedown` on pill and card.
- Replace with `execCommand('insertText')` on contenteditable and `setRangeText` + `input` event on input/textarea; undo mirrors the same mechanism.
- Popup as a two-view panel (onboarding when no key, settings otherwise) autosaving every change to `chrome.storage.local`.

## Tasks

- [x] T1 Scaffold MV3 manifest, icons and shared constants.
- [x] T2 Background: settings/catalog storage, OpenCode Go models + chat-completions SSE client, prompt, error mapping, context menu and command triggers.
- [x] T3 Content script: selection capture, pill, card states, language menu, copy, replace/undo, settings sync.
- [x] T4 Popup: onboarding with key validation, settings (language, pill toggle, model, effort, shortcut, key), live catalog refresh and statuses.
- [x] T5 Brand assets and `preview.html` (logo board, popup mock, four-step demo, details), responsive at 1280 and 390.
- [x] T6 README, product docs, ADR, specs index and audit; playbook checks green.

## Verification

- `node --check` passes for `extension/shared.js`, `background.js`, `content.js`, `popup.js`; manifest JSON parses; every icon/popup/worker path referenced by the manifest exists.
- Playwright Chromium with the unpacked extension and the real OpenCode Go API (`deepseek-v4.1-flash`, effort `low`): contenteditable select → pill → streaming → `Sostituisci` → `Annulla` restores the original; textarea select → `Sostituisci` → `Annulla` restores; static paragraph shows `Copia` as only/primary action and the language switch re-translates to French; Escape closes the card; missing key shows the `Manca la chiave API` error.
- Real extension popup: onboarding validates the key, live catalog shows 21 models, model change updates effort options (Kimi K3.1 Pro → Veloce/Preciso/Massimo, HY4 → Off/Preciso, MiMo → no effort row), settings persist after reload, invalid key sets `Chiave da controllare`.
- `preview.html` passes interaction QA at 1280 px and 390 px (no console errors, no horizontal overflow, step buttons/Rigioca/language switch/model mock work).
- `node scripts/spec-audit.mjs --strict` passes after bootstrap.

## Findings

- OpenCode Go rejects `POST /chat/completions` without the `x-opencode-session` header (`MissingSessionID`); a stable UUID per install fixes it.
- The catalog lists 41 models but only 21 declare the `chat-completions` API; GPT-6 Luna is Responses-only and Claude models are Messages-only, so v0.1 filters the model list to chat-completions and skips the other API families.
- Streaming responses interleave `reasoning_content` deltas before/alongside `content`; only `delta.content` is forwarded to the card and the reasoning text never reaches the page.
- `reasoning_effort` values are model-specific (`deepseek-v4.1-flash`: low, high, max); `reasoning_effort` must be omitted when a model declares no reasoning effort.
- Clicking the card's language chip opened the menu and immediately closed it because the card-level click handler treated the button as an outside click; the handler now ignores clicks originating from `.v-lang-btn` and `.v-lang-menu`.
- Holding focus and selection requires `preventDefault` on `mousedown` for pill and card; with it, `execCommand('insertText')` replaces the selected text in contenteditable fields and the saved Range is a working fallback when the live selection is gone.
- A programmatically focused textarea suppresses page-level selection detection: while a text field is active, only its own selection counts. Mouse users blur the field by clicking elsewhere, so this is expected behavior rather than a bug.
