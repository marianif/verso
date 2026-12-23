# 01 — Usage: triggers, card states, replace and undo

Owner: the user-visible behavior on a page (selection pill, card, replace, copy, limits) and the copy shown there.

## Triggers

| Trigger | When it works | What happens |
|---|---|---|
| Selection pill | Setting `pillEnabled` is on and the selection is non-empty after `mouseup` or a Shift selection key up | Pill `Traduci → EN` (target code in capitals) appears at the end of the selection; click starts a translation |
| Shortcut | `⌥⇧T` (`Alt+Shift+T`, command `translate-selection`) | Service worker asks the active tab to translate the current selection immediately |
| Context menu | Right-click on a selection → `Traduci con Verso` | Same message to the tab; starts a translation immediately |

- The pill only shows when the setting is on; shortcut and context menu always work.
- A focused text `input` (text/search/url/email/tel) or `textarea` uses its own `selectionStart/selectionEnd`; password and non-text inputs are ignored. Any other page selection goes through `window.getSelection()`; if its ancestor is contenteditable the selection is replaceable, otherwise it is static.
- Clicking inside the pill or card never steals focus or collapses the selection (`mousedown` is prevented).
- The pill hides on outside mousedown, scroll, resize, Escape, when a card opens, or when the setting is turned off. A card closes on outside mousedown, page scroll, resize, Escape or its close button.

## Card states

```
loading (skeleton, meta "Sto traducendo…")
  └─ start meta {Model name} · {Effort label} → streaming (result grows, blinking caret)
        └─ done (actions enabled) ─ replace ─▶ applied ("Testo sostituito", Copia + Annulla)
  └─ error (title + message, Riprova when retryable)
```

| State | Actions shown | Notes |
|---|---|---|
| `loading` / `streaming` | none | Close button and language chip stay available |
| `done` | `Copia` + `Sostituisci` (primary) if replaceable | Static selection: `Copia` is the only and primary action |
| `done` on static text | `Copia` (primary, coral) | `Sostituisci` hidden |
| `applied` | `Copia` + `Annulla` | Language chip hidden; body shows `Testo sostituito` |
| `error` | `Riprova` unless code is `NO_KEY` or `EMPTY` | Language chip still available to retry in another language |

- The card is 368 px wide (max viewport − 20 px), opens below the selection when it fits, otherwise above; it is clamped to the viewport and tracks the selection anchor while the text streams. The result area stops growing at 232 px and scrolls internally.
- Changing the language from the chip (25 native names) re-runs the translation of the original snapshot; it does not touch the page text.
- `Copia` uses `navigator.clipboard.writeText`, then a hidden-textarea `execCommand('copy')` fallback; the button reads `Copiato ✓` for 1.6 s, or meta flashes a manual-copy hint on failure.
- Translation text longer than the result area scrolls inside the card; the page behind is never modified until `Sostituisci`.

## Replace and undo rules

**Contenteditable** (composer editors, rich text):

1. Focus the editable; use the live selection if still inside it, otherwise restore the saved Range clone.
2. `document.execCommand('insertText', false, translation)`; if it returns false, delete the range, insert a text node, move the caret after it and dispatch a bubbling `InputEvent('input')`.
3. `Annulla` focuses the editable and runs `document.execCommand('undo')`.

**Input / textarea:**

1. Focus the field. If `value.slice(start, end)` still equals the original selection, use the saved offsets; otherwise use the current selection offsets.
2. `setRangeText(translation, start, end, 'end')` then dispatch a bubbling `InputEvent('input')`.
3. `Annulla` replaces the inserted range back with the original when the slice still equals the translation; otherwise it flashes a hint to press Cmd+Z.

**Failures** flash a meta message instead of changing state: replace not possible → `Non riesco a sostituire qui: usa Copia.`; undo not possible → `Annulla non riuscito: premi Cmd+Z nel campo.`

## Limits

- Maximum source length: 8,000 characters (`MAX_TEXT`); longer selections end in an error card.
- Empty or whitespace-only selections never open a card.
- Nothing is stored about a translation: no history, no last result after the card closes.
- A translation request lives as long as its port: closing the card, replacing the page or losing the background disconnects it and aborts the request. There is no client-side timeout.
- Page scroll/resize closes an open card and hides the pill.

## Card and pill copy

| Element | Copy |
|---|---|
| Pill | `Traduci` + `→ {CODE}` (e.g. `→ EN`) |
| Card header | `verso`, language chip `→ {Native name}` (e.g. `→ English`), close ✕ |
| Meta while loading | `Sto traducendo…` |
| Meta when known | `{Model name} · {Effort label}` (e.g. `DeepSeek V4.1 Flash 1214 · Veloce`) |
| Buttons | `Copia`, `Sostituisci`, `Annulla`, `Riprova` |
| Applied | `Testo sostituito` |
| Copied feedback | `Copiato ✓` |
| Error titles | `Manca la chiave API`, `Chiave non valida`, `Troppe richieste`, `Testo troppo lungo`, `Nessuna connessione`, `Credito esaurito`, `Nessuna traduzione`, `Nessun testo`, `Traduzione non riuscita` (default), `Connessione interrotta`, `Estensione non disponibile` |

Error codes and their server messages are owned by [`04-api.md`](04-api.md); the error titles above are mapped in the content script.
