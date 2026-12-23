# 05 — Build: stack, layout, checks, versioning, distribution

Owner: how the repository is built, checked, versioned and distributed.

## Stack

- Chromium Manifest V3 extension, plain JavaScript classic scripts — no bundler, no framework, no runtime dependency. Node is used only for syntax checks and the spec audit.
- `extension/` is loaded unpacked as-is; `preview.html` is a standalone brand/flow preview outside the extension package.
- `shared.js` is shared three ways: `importScripts('shared.js')` in the service worker, the first file of the content-script list, and a `<script>` before `popup.js` in the popup.

## Layout

```
manifest.json              MV3: action popup, service worker, content script, command, host permission
shared.js                  API base, MAX_TEXT, LANGUAGES, effort labels/hints, FALLBACK_MODELS, defaults, helpers
background.js              settings/catalog storage, OpenCode Go requests, SSE, error mapping, context menu, command
content.js                 closed shadow-root overlay: pill, card, replace/undo/copy, selection capture
popup.html / popup.css / popup.js   onboarding + settings
icons/                     icon.svg + icon-16/32/48/128.png
scripts/spec-audit.mjs     Lean Spec Kit mechanical audit (copied from the skill)
.github/workflows/spec-audit.yml   runs the audit on push / pull request
preview.html               static preview of brand, popup mock and 4-step flow (not shipped in the extension)
PRODUCT.md, docs/, specs/  Lean Spec Kit truth and work
AGENTS.md                  agent notes: reading table + spec-driven rules
LICENSE                    MIT, Copyright (c) 2026 Federica Mariani
```

## Manifest facts

- Name `Verso — Translate & Replace`, short name `Verso`, version `0.1.0` (kept in sync with the popup footer `Verso 0.1.0`).
- Permissions: `storage`, `contextMenus`; host permission `https://opencode.ai/*`; no `tabs` permission (active-tab queries and messages to injected content scripts need none).
- Content script `shared.js` + `content.js` on `<all_urls>`, top frame only, `document_idle`.
- Command `translate-selection`: `Alt+Shift+T` (also on mac).
- Context menu item `verso-translate`, title `Translate with Verso`, context `selection`; recreated on install/startup.

## Load locally

1. `brave://extensions` (or `chrome://extensions`) → enable Developer mode → **Load unpacked** → select `extension/`.
2. Open the popup, paste the OpenCode Go key (`jq -r '."opencode-go".key' ~/.local/share/opencode/auth.json | pbcopy`).

## Checks

- Syntax: `for f in extension/shared.js extension/background.js extension/content.js extension/popup.js; do node --check "$f"; done` and `python3 -m json.tool extension/manifest.json > /dev/null`.
- Spec audit: `node scripts/spec-audit.mjs --strict` (also runs in GitHub Actions).
- End-to-end verification used during v0.1 (Playwright Chromium with the unpacked extension, against the real OpenCode Go API; scripts were run ad hoc and are not committed because they read the user's key at runtime): contenteditable pill → streaming → Replace → Undo; textarea select → Replace → Undo; static paragraph copy-only and per-card language switch to French; Escape closes the card; missing key shows `Missing API key`; real popup onboarding with key validation, live 29-model catalog (10 free), searchable model combobox, model/effort change, persistence after reload and invalid-key state.
- Preview QA: `preview.html` checked at 1280 px and 390 px widths (no horizontal overflow, no console errors; step buttons, Rigioca, language switch and model/effort mock work).
- Not yet verified on the live X composer: replacement relies on `execCommand('insertText')` on a Draft.js contenteditable and must be tried manually; fall back to Copy if the editor blocks it.

## Versioning and release policy

- Version lives in `extension/manifest.json` and the popup footer; changelog-less repo.
- PATCH bumps can be done autonomously; MAJOR and MINOR releases require the user's explicit confirmation. Publishing a release is not a per-commit routine.
- No secrets in the repo: the API key exists only in the browser profile, never in files; examples use dummy keys.

## Distribution

- **GitHub:** public repository `marianif/verso`, MIT (Copyright (c) 2026 Federica Mariani). Repo description, topics, README and all repository content are in English.
- **Chrome Web Store (pending row 0004, not started as of 23 Dec 2026):** blocked on the one-time developer registration fee and account setup (Google account with 2-step verification, DSA non-trader declaration). Required when it starts: clean zip built from `extension/` only (`verso-0.1.0.zip`), store icon 128 px, at least one 1280×800 screenshot, short description ≤132 characters, single-purpose and permission justifications (`<all_urls>` content script + `https://opencode.ai/*`), privacy-policy URL (disclose that selected text is sent to OpenCode Go and the key is stored locally), and a reviewer test API key in the review notes or an Unlisted listing. After store install the extension id changes, so the API key must be pasted again.
- **Planned providers:** OpenAI and Claude compatibility are pending rows 0002/0003; store copy must list providers accurately once they ship (see [`04-api.md`](04-api.md)).
