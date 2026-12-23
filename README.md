# Verso — Translate & Replace

> Give it another turn.

**Select text on any page, translate it with your own LLM, and replace it in place.** A Chromium Manifest V3 extension for Brave and Chrome.

Verso translates the text you select into the language you choose and puts it right where the original was — no copy-paste. It is built for people who draft in one language and publish in another, and it works on any selected text: posts, emails, messages, documents.

- **Preview (logo, popup, demo):** open [`preview.html`](preview.html) in a browser (single file, no network).
- **Extension to load:** the `extension/` folder.
- **Docs:** [`PRODUCT.md`](PRODUCT.md) for product and principles, [`docs/README.md`](docs/README.md) for technical truth, [`specs/README.md`](specs/README.md) for increment status.

## Install in Brave

Verso is **not on the Chrome Web Store yet** (publication is pending row 0004, waiting on the developer account). Load it unpacked:

1. Open `brave://extensions`, turn on **Developer mode** (top right), click **Load unpacked** and choose the `extension/` folder of this repository.
2. Click the **Verso** icon in the toolbar, then paste your OpenCode Go API key. From a Terminal you can copy it with:
   `jq -r '."opencode-go".key' ~/.local/share/opencode/auth.json | pbcopy`
3. The key is stored only in `chrome.storage.local` of your browser. Nothing else leaves the browser except the selected text sent to OpenCode Go when you ask for a translation.

## Usage in short

- **Pill:** select some text and click **Translate → EN** next to it.
- **Shortcut:** `⌥⇧T` (change it in `brave://extensions/shortcuts`).
- **Context menu:** right-click a selection → *Translate with Verso*.
- **Card:** the translation streams in; **Replace** rewrites the text in place, **Undo** restores the original, **Copy** puts it on the clipboard. The language chip switches target language on the fly; Esc or clicking outside closes the card.

Triggers, states and replace rules: [`docs/01-usage.md`](docs/01-usage.md). Settings (language, pill, models, effort, key, shortcut): [`docs/03-ui.md`](docs/03-ui.md) and [`docs/02-model.md`](docs/02-model.md). API and prompt: [`docs/04-api.md`](docs/04-api.md). Build, checks and distribution: [`docs/05-build.md`](docs/05-build.md).

## Status and next steps

v0.1.0 is verified (spec 0001). Planned next increments, listed as `pending` rows in [`specs/README.md`](specs/README.md): **OpenAI** (0002) and **Claude** (0003) provider compatibility, then **Chrome Web Store** publication (0004, waiting on the developer account fee).

## Launch film

A 10-second launch film for X lives in [`launch/`](launch): [`launch/verso-launch-10s.mp4`](launch/verso-launch-10s.mp4) (1920×1080, 60 fps, silent) with its HyperFrames source, storyboard and poster.

## License

MIT — Copyright (c) 2026 Federica Mariani. See [`LICENSE`](LICENSE).
