# 0007 — Selection anchoring at the caret

Status: verified
Milestone: M1
Covers: `docs/01-usage.md`
Next step: Slice complete; the pill and card anchor to the selection caret on X-like editors and everywhere else.

## Goal

Fix the reported bug: on X the Verso pill appeared far from the selected text (anchored to the bottom-right of the composer) when the post text was selected. The pill and card must sit at the selection's moving caret.

## Scope

- `captureSelection` in `extension/content.js`: anchor at the caret rect of the selection's moving end (focus), with fallbacks to range end, range start and the last visible line rect; resolve element boundary points to the nearest visible text position; never use `range.getBoundingClientRect()` for anchoring.
- Card anchor = the text line hosting the caret; inputs and textareas keep the field-box anchor.
- No changes to triggers, copy, replace/undo ranges, storage or API.

## Out of scope

- New triggers, UI changes, or moving the pill for text fields (textarea/input keeps the field anchor).

## Contract delta

`docs/01-usage.md` gains the **Anchoring (pill and card)** rules and pill/card geometry. No other truth changes.

## Approach

- Add `resolveTextPosition`, `caretRectAt` (collapsed range at a text position) and visibility-aware `firstTextIn` / `lastTextIn` helpers before `captureSelection`.
- `captureSelection` builds the pill anchor from the caret rect; picks the hosting line from the range's positive-size client rects for the card anchor; returns a zero-width `endRect` at the caret.
- Keep `showPill` geometry unchanged.

## Tasks

- [x] T1 Caret-based selection anchoring in `extension/content.js`.
- [x] T2 Position regression test with an X-like (Draft.js-like) editor and select-all ranges.
- [x] T3 Docs fold-back and spec.

## Verification

- Position test with the unpacked extension on a local page (Playwright Chromium):
  - X-like nested contenteditable, select-all at editor level (whole-block range): pill at 8 px under the text line and 64 px left of the caret (measured 75, 66 next to a text line ending at 139, 58); the card opens under that line at its left edge.
  - plain contenteditable text-node selection (forward): pill at caretX − 64, caret bottom + 8.
  - backward selection: pill anchored at the focus (start) caret.
  - static paragraph select-all at element level: pill at the end of the text line.
- Full live E2E regression: contenteditable/textarea translate, replace and undo, static copy-only, French switch, Escape close, free-model limit error, missing key — all pass.
- `node --check extension/content.js`; `node scripts/spec-audit.mjs --strict`.

## Findings

- Range geometry is unreliable on Draft.js-style editors: when the selection covers whole blocks, `range.getClientRects()` / `getBoundingClientRect()` include a block-level rect as wide as the editor (e.g. 900 px for a 102 px word), and the box can sit at the bottom-right of the composer. The old code used the bounding box and the last raw rect, hence the far pill.
- A collapsed range at an element-boundary DOM point measures 0×0, so element offsets must first be resolved to the nearest visible text position inside the container before calling `getClientRects()` on the collapsed range.
- Anchoring to `focusNode/focusOffset` (the moving end) also handles backward selections naturally: the pill appears where the drag ended.
