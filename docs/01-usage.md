# 01 — Usage: triggers, card states, replace and undo

Owner: the user-visible behavior on a page (selection pill, card, replace, copy, limits) and the copy shown there.

## Triggers

| Trigger | When it works | What happens |
|---|---|---|
| Selection pill | Setting `pillEnabled` is on and the selection is non-empty after `mouseup` or a Shift selection key up | Pill `Translate → EN` (target code in capitals) appears at the end of the selection; click starts a translation |
| Shortcut | `⌥⇧T` (`Alt+Shift+T`, command `translate-selection`) | Service worker asks the active tab to translate the current selection immediately |
| Context menu | Right-click on a selection → `Translate with Verso` | Same message to the tab; starts a translation immediately |

- The pill only shows when the setting is on; shortcut and context menu always work.
- A focused text `input` (text/search/url/email/tel) or `textarea` uses its own `selectionStart/selectionEnd`; password and non-text inputs are ignored. Any other page selection goes through `window.getSelection()`; if its ancestor is contenteditable the selection is replaceable, otherwise it is static.
- Clicking inside the pill or card never steals focus or collapses the selection (`mousedown` is prevented).
- The pill hides on outside mousedown, scroll, resize, Escape, when a card opens, or when the setting is turned off. A card closes on outside mousedown, page scroll, resize, Escape or its close button.

## Card states

```
loading (skeleton, meta "Translating…")
  └─ start meta {Model name} · {Effort label} → streaming (result grows, blinking caret)
        └─ done (actions enabled) ─ replace ─▶ applied ("Text replaced", Copy + Undo)
  └─ error (title + message, Retry when retryable)
```

| State | Actions shown | Notes |
|---|---|---|
| `loading` / `streaming` | none | Close button and language chip stay available |
| `done` | `Copy` + `Replace` (primary) if replaceable | Static selection: `Copy` is the only and primary action |
| `done` on static text | `Copy` (primary, coral) | `Replace` hidden |
| `applied` | `Copy` + `Undo` | Language chip hidden; body shows `Text replaced` |
| `error` | `Retry` unless code is `NO_KEY` or `EMPTY` | Language chip still available to retry in another language |

- The card is 368 px wide (max viewport − 20 px), opens below the selection when it fits, otherwise above; it is clamped to the viewport and tracks the selection anchor while the text streams. The result area stops growing at 232 px and scrolls internally.
- Changing the language from the chip (25 native names) re-runs the translation of the original snapshot; it does not touch the page text.
- `Copy` uses `navigator.clipboard.writeText`, then a hidden-textarea `execCommand('copy')` fallback; the button reads `Copied ✓` for 1.6 s, or meta flashes a manual-copy hint on failure.
- Translation text longer than the result area scrolls inside the card; the page behind is never modified until `Replace`.

## Anchoring (pill and card)

- The pill and the card anchor to the **text caret at the selection's moving end** (`window.getSelection().focusNode/focusOffset`), not to `range.getBoundingClientRect()`: contenteditable editors such as Draft.js on X can report whole-block rects for a select-all range, which pushed the pill far from the text.
- If the focus boundary is an element offset, the nearest visible text position inside it is resolved first; the caret rect comes from a collapsed range at that text position. Fallbacks in order: range end, range start, the last visible line rect of the range.
- Pill geometry: horizontally `caretX − min(45% of pill width, 64 px)`, 8 px under the caret line, clamped to the viewport (flips above the line when there is no room below).
- Card geometry: anchored to the text line that hosts the caret (its left edge, clamped to the viewport); inputs and textareas anchor to the field's box instead.
- Heavy leaf/selection rects are ignored for anchoring; the selection text itself and the replace/undo range are unchanged.

## Replace and undo rules

**Contenteditable** (composer editors, rich text):

1. Focus the editable; use the live selection if still inside it, otherwise restore the saved Range clone.
2. `document.execCommand('insertText', false, translation)`; if it returns false, delete the range, insert a text node, move the caret after it and dispatch a bubbling `InputEvent('input')`.
3. `Undo` focuses the editable and runs `document.execCommand('undo')`.

**Input / textarea:**

1. Focus the field. If `value.slice(start, end)` still equals the original selection, use the saved offsets; otherwise use the current selection offsets.
2. `setRangeText(translation, start, end, 'end')` then dispatch a bubbling `InputEvent('input')`.
3. `Undo` replaces the inserted range back with the original when the slice still equals the translation; otherwise it flashes a hint to press Cmd+Z.

**Failures** flash a meta message instead of changing state: replace not possible → `Cannot replace here: use Copy.`; undo not possible → `Undo failed: press Cmd+Z in the field.`

## Limits

- Maximum source length: 8,000 characters (`MAX_TEXT`); longer selections end in an error card.
- Empty or whitespace-only selections never open a card.
- Nothing is stored about a translation: no history, no last result after the card closes.
- A translation request lives as long as its port: closing the card, replacing the page or losing the background disconnects it and aborts the request. There is no client-side timeout.
- Page scroll/resize closes an open card and hides the pill.

## Card and pill copy

| Element | Copy |
|---|---|
| Pill | `Translate` + `→ {CODE}` (e.g. `→ EN`) |
| Card header | `verso`, language chip `→ {Native name}` (e.g. `→ English`), close ✕ |
| Meta while loading | `Translating…` |
| Meta when known | `{Model name} · {Effort label}` (e.g. `DeepSeek V4.1 Flash 1214 · Fast`) |
| Buttons | `Copy`, `Replace`, `Undo`, `Retry` |
| Applied | `Text replaced` |
| Copied feedback | `Copied ✓` |
| Error titles | `Missing API key`, `Invalid key`, `Too many requests`, `Free limit reached`, `Text too long`, `No connection`, `Credit exhausted`, `No translation`, `No text`, `Translation failed` (default), `Connection interrupted`, `Extension unavailable` |

Error codes and their server messages are owned by [`04-api.md`](04-api.md); the error titles above are mapped in the content script.
