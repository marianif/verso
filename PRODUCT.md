# PRODUCT.md

> Owning doc for what Verso is, why it exists, for whom, scope, principles,
> success signals and risks. Behavior lives in `docs/`; work lives in `specs/`.

## What it is

Verso is a Chromium (Manifest V3) browser extension for Brave and Chrome that translates the text a user has selected — on any page, in any text field — and puts the translation where the original was. A selection pill, a keyboard shortcut (⌥⇧T by default) and a context-menu item open a card that streams the translation and offers Replace (in place), Undo and Copy. Translations come from the user's own OpenCode Go account (BYOK); the default target language is English.

## Why

Writing in a second language on the web means copying text out to a translator and pasting it back, losing formatting and place. People who write posts, emails and messages in another language need the translation in the field itself, with the tone of the original intact and the model and reasoning effort visible and controllable.

## For whom

- People who draft in one language and publish in another (for example Italian writers publishing on X in English).
- Users of OpenCode Go who already have an API key and want a fast, local-first text tool with model and effort control.

## Scope

- **In now (v0.1, spec 0001):** selection pill, shortcut and context menu; streaming translation card; in-place replace with undo on input, textarea and contenteditable fields; copy-only on static text; per-card target-language switch; 25 target languages with English default; 29 models with per-model effort — the 21 chat-completions models of OpenCode Go plus 8 free OpenCode Zen models (10 free in all), picked from a searchable dropdown; live catalog with a built-in fallback; onboarding and settings popup with local API-key storage.
- **Not now:** direct OpenAI and Anthropic Claude providers (pending rows 0002 and 0003 in [`specs/README.md`](specs/README.md)); Chrome Web Store publication (pending row 0004, waiting on the developer-account fee); translation history, tone presets and extra shortcuts (ideas only). Integration contracts live in [`docs/04-api.md`](docs/04-api.md); build and distribution in [`docs/05-build.md`](docs/05-build.md).

## Principles

- **The text stays where it is.** Replacing in place, with undo, is the default outcome; copying is the fallback when a field cannot be edited.
- **The user owns the model choice.** Model and effort are chosen in settings and shown on the card with the result.
- **Local by default.** The API key lives only in `chrome.storage.local` and is used only by the service worker; selected text is sent only to the provider when the user asks for a translation.
- **Nothing leaks into the page.** The overlay lives in a closed shadow root with constructable stylesheets, so page CSS cannot break it and it cannot style the page.
- **Small surface, predictable behavior.** One request per translation, one active card, one active spec at a time.

## Success signals

- Selecting text and pressing ⌥⇧T (or clicking the pill) streams a translation into the card, and Replace rewrites the exact selected range.
- On a contenteditable field and a textarea the original text is restored by Undo.
- The popup loads the live catalog (29 models at v0.1, 10 of them free) and the effort row matches the selected model.
- No API key appears in page DOM or in any request other than to the configured provider.

## Constraints and risks

- **Provider coupling.** v0.1 speaks only OpenAI-compatible chat-completions: the OpenCode Go models and the free OpenCode Zen models. Entries exposed through other APIs (Responses, Messages, …) are filtered out (29 of 159 catalog entries at v0.1), and free models can hit a per-account usage limit (shown as Free limit reached). Pending specs 0002 (OpenAI) and 0003 (Claude) address the paid providers.
- **Site editors.** Replacement relies on `document.execCommand('insertText')` for contenteditable fields and `setRangeText` for inputs; editors that block synthetic input fall back to Copy.
- **Key handling.** The user's OpenCode Go key is a paid-plan credential: stored in the browser only, never logged, never bundled.
- **Chrome Web Store.** Verso needs the user's own API key, so a public listing requires reviewer test credentials; publication is pending row 0004 and waits on the developer-account fee.
- **No history.** Nothing is kept about past translations; undo exists only while the page and card live.
