/* Verso — content script.
 * Draws the selection pill and the translation card inside a closed shadow root,
 * speaks with the service worker over a port and replaces text in place.
 */
(() => {
  'use strict';

  const S = globalThis.VersoShared;
  if (!S || globalThis.__versoContentLoaded) return;
  globalThis.__versoContentLoaded = true;

  const HOST_ID = 'verso-overlay-root';
  const MAX_TEXT = S.MAX_TEXT;
  const LANGS = S.LANGUAGES;

  const CSS = `
*, *::before, *::after { box-sizing: border-box; }
[hidden] { display: none !important; }

.v-pill {
  all: initial;
  box-sizing: border-box;
  position: fixed; left: 0; top: 0; z-index: 2147483647; pointer-events: auto;
  display: inline-flex; align-items: center; gap: 7px;
  height: 36px; margin: 0; padding: 0 12px 0 6px;
  border: 0; border-radius: 999px; background: #1A1713; color: #FFF7EA;
  font-family: "Avenir Next", "Nunito", "Segoe UI", ui-rounded, system-ui, -apple-system, sans-serif;
  font-size: 13px; font-weight: 600; line-height: 1; letter-spacing: 0.01em;
  text-transform: none; text-align: left; white-space: nowrap;
  cursor: pointer; user-select: none; -webkit-user-select: none;
  box-shadow: 0 10px 24px -8px rgba(26, 23, 19, 0.45), 0 2px 6px rgba(26, 23, 19, 0.18);
  transition: transform 0.16s ease, box-shadow 0.16s ease, background 0.16s ease;
}
.v-pill:hover { background: #000000; transform: translateY(-1px); box-shadow: 0 14px 28px -8px rgba(26, 23, 19, 0.5), 0 2px 6px rgba(26, 23, 19, 0.2); }
.v-pill:active { transform: translateY(0) scale(0.98); }
.v-pill:focus-visible { outline: 2px solid #FF5A36; outline-offset: 2px; }
.v-pill-mark { display: inline-flex; align-items: center; justify-content: center; width: 22px; height: 22px; line-height: 0; }
.v-pill-lang { color: #FF8A6B; font-size: 12px; font-weight: 700; letter-spacing: 0.05em; }
.v-pill.v-pop { animation: v-pop 0.22s cubic-bezier(0.2, 0.9, 0.3, 1.2); }

@keyframes v-pop {
  from { opacity: 0; transform: translateY(4px) scale(0.94); }
  to { opacity: 1; transform: translateY(0) scale(1); }
}

.v-card {
  all: initial;
  box-sizing: border-box;
  position: fixed; left: 0; top: 0; z-index: 2147483647; pointer-events: auto;
  display: block; width: 368px; max-width: calc(100vw - 20px);
  background: #FFFDF8; color: #1A1713;
  border: 1px solid rgba(26, 23, 19, 0.10); border-radius: 18px;
  font-family: "Avenir Next", "Nunito", "Segoe UI", ui-rounded, system-ui, -apple-system, sans-serif;
  font-size: 14px; font-weight: 400; line-height: 1.45; letter-spacing: normal;
  text-align: left; direction: ltr; white-space: normal; text-transform: none;
  box-shadow: 0 24px 60px -18px rgba(26, 23, 19, 0.38), 0 6px 18px rgba(26, 23, 19, 0.08);
  animation: v-rise 0.2s cubic-bezier(0.2, 0.9, 0.3, 1.15);
}
.v-card *, .v-card *::before, .v-card *::after { box-sizing: border-box; }

@keyframes v-rise {
  from { opacity: 0; transform: translateY(6px) scale(0.985); }
  to { opacity: 1; transform: translateY(0) scale(1); }
}

.v-card-head { position: relative; display: flex; align-items: center; gap: 8px; padding: 12px 12px 8px 14px; }
.v-brand { display: inline-flex; align-items: center; gap: 6px; flex: none; }
.v-brand-mark { display: inline-flex; width: 22px; height: 22px; line-height: 0; }
.v-word { font-family: "Avenir Next", "Nunito", "Segoe UI", ui-rounded, system-ui, -apple-system, sans-serif; font-size: 15px; font-weight: 700; letter-spacing: -0.01em; color: #1A1713; }

.v-lang-btn {
  display: inline-flex; align-items: center; gap: 5px; height: 28px; margin: 0; padding: 0 9px;
  border: 1px solid #E8E0D2; border-radius: 999px; background: #F7F2E8; color: #1A1713;
  font-family: inherit; font-size: 12px; font-weight: 600; line-height: 1; cursor: pointer;
  transition: background 0.15s ease, border-color 0.15s ease;
}
.v-lang-btn:hover { background: #F1EADD; border-color: #DED4C2; }
.v-lang-btn:focus-visible { outline: 2px solid #FF5A36; outline-offset: 2px; }
.v-lang-arrow { color: #FF5A36; font-weight: 700; font-size: 13px; }
.v-chev { opacity: 0.55; flex: none; }

.v-close { margin-left: auto; width: 28px; height: 28px; padding: 0; display: grid; place-items: center; border: 0; border-radius: 8px; background: transparent; color: #857C6F; cursor: pointer; }
.v-close:hover { background: #F3EDE2; color: #1A1713; }
.v-close:focus-visible { outline: 2px solid #FF5A36; outline-offset: 2px; }

.v-lang-menu {
  position: absolute; top: 46px; left: 82px; z-index: 5; width: 232px; max-height: 262px; overflow: auto;
  padding: 6px; background: #FFFDF8; border: 1px solid rgba(26, 23, 19, 0.12); border-radius: 14px;
  box-shadow: 0 18px 44px -12px rgba(26, 23, 19, 0.35), 0 4px 10px rgba(26, 23, 19, 0.06);
}
.v-lang-item {
  display: flex; align-items: center; justify-content: space-between; gap: 8px; width: 100%;
  margin: 0; padding: 7px 9px; border: 0; border-radius: 8px; background: transparent;
  font-family: inherit; font-size: 13px; font-weight: 500; color: #1A1713; text-align: left; cursor: pointer;
}
.v-lang-item:hover { background: #F5EFE3; }
.v-lang-item[aria-selected="true"] { background: #FFE9E1; color: #B93618; font-weight: 600; }
.v-check { opacity: 0; font-size: 12px; font-weight: 700; }
.v-lang-item[aria-selected="true"] .v-check { opacity: 1; }

.v-body { padding: 2px 16px 14px; }
.v-result {
  max-height: 232px; overflow: auto; white-space: pre-wrap; overflow-wrap: anywhere;
  font-size: 15px; line-height: 1.5; color: #1A1713; unicode-bidi: plaintext;
}
.v-result.v-streaming::after {
  content: ""; display: inline-block; width: 2px; height: 1em; margin-left: 2px;
  vertical-align: -0.15em; background: #FF5A36; animation: v-blink 1s steps(2) infinite;
}
@keyframes v-blink { 50% { opacity: 0; } }

.v-skeleton { display: grid; gap: 8px; padding: 4px 0 3px; }
.v-skeleton i { display: block; height: 11px; border-radius: 6px; background: linear-gradient(90deg, #EFE8DB 0%, #FAF5EC 45%, #EFE8DB 100%); background-size: 220% 100%; animation: v-shimmer 1.2s linear infinite; }
.v-skeleton i:nth-child(1) { width: 92%; }
.v-skeleton i:nth-child(2) { width: 74%; }
.v-skeleton i:nth-child(3) { width: 46%; }
@keyframes v-shimmer { from { background-position: 120% 0; } to { background-position: -100% 0; } }

.v-error-title { margin: 2px 0 3px; font-size: 14px; font-weight: 700; color: #1A1713; }
.v-error-text { font-size: 13px; line-height: 1.45; color: #6F675C; }

.v-applied { display: flex; align-items: center; gap: 8px; padding: 2px 0; font-size: 14px; font-weight: 600; color: #1E7A54; }
.v-applied-mark { display: inline-grid; place-items: center; width: 20px; height: 20px; border-radius: 999px; background: #DDF1E7; color: #1E7A54; font-size: 11px; font-weight: 700; }

.v-foot { display: flex; align-items: center; gap: 10px; min-height: 52px; padding: 10px 12px 12px 16px; border-top: 1px solid #EFE9DD; }
.v-meta { flex: 1; min-width: 0; font-size: 11px; line-height: 1.25; color: #8B8173; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.v-actions { display: flex; gap: 6px; flex: none; }
.v-btn {
  height: 32px; margin: 0; padding: 0 12px; border: 1px solid transparent; border-radius: 10px;
  font-family: inherit; font-size: 12.5px; font-weight: 600; line-height: 1; white-space: nowrap;
  cursor: pointer; transition: background 0.15s ease, border-color 0.15s ease, transform 0.1s ease;
}
.v-btn:active { transform: scale(0.97); }
.v-btn:focus-visible { outline: 2px solid #FF5A36; outline-offset: 2px; }
.v-btn-primary { background: #FF5A36; color: #FFFFFF; }
.v-btn-primary:hover { background: #F04A27; }
.v-btn-ghost { background: #FFFDF8; border-color: #E3DBCB; color: #1A1713; }
.v-btn-ghost:hover { background: #F7F2E8; }

@media (prefers-reduced-motion: reduce) {
  .v-pill, .v-card, .v-pill.v-pop, .v-skeleton i, .v-result.v-streaming::after { animation: none !important; transition: none !important; }
}
`;

  /* ---------------------------------------------------------------- state */

  let host = null;
  let shadow = null;
  let els = {};
  let settings = { targetLang: 'en', pillEnabled: true };
  let lastSelection = null;
  let state = null;
  let activePort = null;
  let anchorRect = null;
  let anchorPlacement = null;
  let copyResetTimer = 0;
  let metaResetTimer = 0;

  /* ---------------------------------------------------------------- small helpers */

  function clamp(value, min, max) {
    return Math.min(Math.max(value, min), Math.max(min, max));
  }

  function markSvg(size) {
    return '<svg width="' + size + '" height="' + size + '" viewBox="0 0 128 128" aria-hidden="true" focusable="false">' +
      '<rect width="128" height="128" rx="30" fill="#FF5A36"/>' +
      '<path d="M43 80 L43 101 Q43 107 48 104 L67 86 Z" fill="#FFF7EA"/>' +
      '<rect x="22" y="24" width="84" height="62" rx="18" fill="#FFF7EA"/>' +
      '<path d="M44 45 L64 70 L84 45" fill="none" stroke="#FF5A36" stroke-width="12" stroke-linecap="round" stroke-linejoin="round"/>' +
      '</svg>';
  }

  function buildMarkup() {
    const mark = markSvg(22);
    return [
      '<button type="button" class="v-pill" hidden aria-label="Translate the selected text with Verso">',
      '  <span class="v-pill-mark">' + mark + '</span>',
      '  <span class="v-pill-text">Translate</span>',
      '  <span class="v-pill-lang">→ EN</span>',
      '</button>',
      '<div class="v-card" hidden role="dialog" aria-label="Verso — translation">',
      '  <div class="v-card-head">',
      '    <span class="v-brand"><span class="v-brand-mark">' + mark + '</span><span class="v-word">verso</span></span>',
      '    <button class="v-lang-btn" type="button" aria-haspopup="listbox" aria-expanded="false" title="Change target language">',
      '      <span class="v-lang-arrow">→</span><span class="v-lang-name">English</span>',
      '      <svg class="v-chev" width="10" height="10" viewBox="0 0 10 10" aria-hidden="true"><path d="M2 3.5 L5 6.5 L8 3.5" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>',
      '    </button>',
      '    <button class="v-close" type="button" aria-label="Close" title="Close (Esc)">',
      '      <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><path d="M2 2 L10 10 M10 2 L2 10" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>',
      '    </button>',
      '    <div class="v-lang-menu" role="listbox" aria-label="Target language" hidden></div>',
      '  </div>',
      '  <div class="v-body">',
      '    <div class="v-result" dir="auto" aria-live="polite"></div>',
      '    <div class="v-skeleton" aria-hidden="true"><i></i><i></i><i></i></div>',
      '    <div class="v-error" role="alert" hidden><div class="v-error-title"></div><div class="v-error-text"></div></div>',
      '    <div class="v-applied" hidden><span class="v-applied-mark">✓</span><span class="v-applied-text">Text replaced</span></div>',
      '  </div>',
      '  <div class="v-foot">',
      '    <div class="v-meta"></div>',
      '    <div class="v-actions">',
      '      <button class="v-btn v-btn-ghost" type="button" data-act="copy" hidden>Copy</button>',
      '      <button class="v-btn v-btn-primary" type="button" data-act="replace" hidden>Replace</button>',
      '      <button class="v-btn v-btn-ghost" type="button" data-act="undo" hidden>Undo</button>',
      '      <button class="v-btn v-btn-primary" type="button" data-act="retry" hidden>Retry</button>',
      '    </div>',
      '  </div>',
      '</div>'
    ].join('\n');
  }

  /* ---------------------------------------------------------------- selection */

  function isTextField(el) {
    if (!el || !el.tagName) return false;
    if (el.tagName === 'TEXTAREA') return true;
    if (el.tagName !== 'INPUT') return false;
    const type = (el.getAttribute('type') || 'text').toLowerCase();
    return ['text', 'search', 'url', 'email', 'tel'].indexOf(type) !== -1;
  }

  function findEditable(node) {
    let el = node;
    let guard = 0;
    while (el && guard++ < 80) {
      if (el.nodeType === 1) {
        if (el.isContentEditable) return el;
        if (el.parentElement) { el = el.parentElement; continue; }
      }
      const root = el.getRootNode ? el.getRootNode() : null;
      if (root && root.host) { el = root.host; continue; }
      break;
    }
    return null;
  }

  function isVisibleTextNode(node) {
    const parent = node.parentElement;
    if (!parent) return false;
    if (typeof parent.getClientRects === 'function' && parent.getClientRects().length === 0) return false;
    return true;
  }

  function firstTextIn(node) {
    if (!node) return null;
    if (node.nodeType === 3) return node.data.length && isVisibleTextNode(node) ? node : null;
    if (node.nodeType !== 1 && node.nodeType !== 11) return null;
    const kids = node.childNodes;
    for (let i = 0; i < kids.length; i += 1) {
      const found = firstTextIn(kids[i]);
      if (found) return found;
    }
    return null;
  }

  function lastTextIn(node) {
    if (!node) return null;
    if (node.nodeType === 3) return node.data.length && isVisibleTextNode(node) ? node : null;
    if (node.nodeType !== 1 && node.nodeType !== 11) return null;
    const kids = node.childNodes;
    for (let i = kids.length - 1; i >= 0; i -= 1) {
      const found = lastTextIn(kids[i]);
      if (found) return found;
    }
    return null;
  }

  /** Resolve a DOM boundary point (element, offset) to the neighbouring text position. */
  function resolveTextPosition(container, offset) {
    if (!container) return null;
    if (container.nodeType === 3) return { node: container, offset: clamp(offset, 0, container.data.length) };
    if (container.nodeType !== 1) return null;
    const children = container.childNodes;
    const index = clamp(offset, 0, children.length);
    for (let i = index - 1; i >= 0; i -= 1) {
      const previous = lastTextIn(children[i]);
      if (previous) return { node: previous, offset: previous.data.length };
    }
    for (let i = index; i < children.length; i += 1) {
      const next = firstTextIn(children[i]);
      if (next) return { node: next, offset: 0 };
    }
    return null;
  }

  /** Caret rectangle at a selection boundary, or null when it cannot be measured. */
  function caretRectAt(container, offset) {
    try {
      const point = resolveTextPosition(container, offset);
      if (!point) return null;
      const r = document.createRange();
      r.setStart(point.node, point.offset);
      r.collapse(true);
      const list = r.getClientRects();
      for (let i = list.length - 1; i >= 0; i -= 1) {
        if (list[i].height > 0) return list[i];
      }
      const b = r.getBoundingClientRect();
      if (b.height > 0) return b;
    } catch (_) { /* ignore */ }
    return null;
  }

  function captureSelection() {
    try {
      const active = document.activeElement;
      if (active && isTextField(active)) {
        const start = active.selectionStart;
        const end = active.selectionEnd;
        if (typeof start === 'number' && typeof end === 'number' && end > start) {
          const text = active.value.slice(start, end);
          if (text.trim()) {
            const r = active.getBoundingClientRect();
            return {
              kind: active.tagName === 'TEXTAREA' ? 'textarea' : 'input',
              el: active,
              start: start,
              end: end,
              text: text,
              replaceable: !active.readOnly && !active.disabled,
              rect: { left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height }
            };
          }
        }
        return null;
      }

      const sel = window.getSelection();
      if (!sel || sel.rangeCount === 0 || sel.isCollapsed) return null;
      const text = sel.toString();
      if (!text.trim()) return null;
      const range = sel.getRangeAt(0);

      const lineRects = [];
      const rawRects = range.getClientRects();
      for (let i = 0; i < rawRects.length; i += 1) {
        const r = rawRects[i];
        if (r.width > 0 && r.height > 0) lineRects.push(r);
      }

      // Anchor at the caret where the selection ends (the moving end), never at the
      // bounding box: editors like Draft.js (X) can report whole-block rects for a
      // select-all range, which used to push the pill far away from the text.
      let caret = caretRectAt(sel.focusNode, sel.focusOffset);
      if (!caret) caret = caretRectAt(range.endContainer, range.endOffset);
      if (!caret) caret = caretRectAt(range.startContainer, range.startOffset);
      if (!caret) {
        if (!lineRects.length) return null;
        caret = lineRects[lineRects.length - 1];
      }

      // The text line hosting the caret is the card anchor (its left edge places the card).
      let line = null;
      for (let i = 0; i < lineRects.length; i += 1) {
        const r = lineRects[i];
        if (caret.top < r.bottom + 2 && caret.bottom > r.top - 2 && caret.left >= r.left - 2 && caret.left <= r.right + 2) {
          line = r;
        }
      }
      if (!line) {
        for (let i = 0; i < lineRects.length; i += 1) {
          if (Math.abs(lineRects[i].bottom - caret.bottom) <= 2) line = lineRects[i];
        }
      }
      if (!line) line = caret;

      const anchorLeft = Math.min(line.left, caret.left);
      const anchorRight = Math.max(line.right, caret.left);
      const anchorTop = Math.min(line.top, caret.top);
      const anchorBottom = Math.max(line.bottom, caret.bottom);

      const container = range.commonAncestorContainer;
      const startEl = container.nodeType === 1 ? container : container.parentElement;
      const editable = findEditable(startEl);

      return {
        kind: editable ? 'contenteditable' : 'static',
        el: editable || startEl,
        text: text,
        range: range.cloneRange(),
        replaceable: !!editable,
        rect: {
          left: anchorLeft,
          top: anchorTop,
          right: anchorRight,
          bottom: anchorBottom,
          width: Math.max(1, anchorRight - anchorLeft),
          height: Math.max(1, anchorBottom - anchorTop)
        },
        endRect: { left: caret.left, top: caret.top, right: caret.left, bottom: caret.bottom, width: 0, height: caret.height }
      };
    } catch (_) {
      return null;
    }
  }

  /* ---------------------------------------------------------------- pill */

  function showPill(sel) {
    if (!settings.pillEnabled) { hidePill(); return; }
    const lang = S.languageByCode(settings.targetLang);
    els.pillLang.textContent = '→ ' + String(lang.code).toUpperCase();
    els.pill.hidden = false;
    const w = els.pill.offsetWidth;
    const h = els.pill.offsetHeight;
    const ref = sel.endRect || sel.rect;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    let left = ref.right - Math.min(w * 0.45, 64);
    let top = ref.bottom + 8;
    left = clamp(left, 8, vw - w - 8);
    if (top + h > vh - 8) top = ref.top - h - 8;
    top = clamp(top, 8, vh - h - 8);
    els.pill.style.left = Math.round(left) + 'px';
    els.pill.style.top = Math.round(top) + 'px';
    els.pill.classList.remove('v-pop');
    void els.pill.offsetWidth;
    els.pill.classList.add('v-pop');
  }

  function hidePill() {
    if (!els.pill) return;
    els.pill.hidden = true;
    els.pill.classList.remove('v-pop');
  }

  /* ---------------------------------------------------------------- card placement */

  function positionCard() {
    if (!state || !anchorRect || !els.card || els.card.hidden) return;
    const card = els.card;
    const m = 10;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const cw = card.offsetWidth;
    const ch = card.offsetHeight;
    const left = clamp(anchorRect.left, m, vw - cw - m);
    const below = anchorRect.bottom + 10;
    const above = anchorRect.top - ch - 10;
    if (!anchorPlacement) {
      anchorPlacement = (below + ch > vh - m && above >= m) ? 'above' : 'below';
    }
    let top;
    if (anchorPlacement === 'above') {
      top = above >= m ? above : Math.max(m, Math.min(below, vh - ch - m));
    } else {
      top = below;
      if (top + ch > vh - m) top = vh - ch - m;
    }
    top = Math.max(m, top);
    card.style.left = Math.round(left) + 'px';
    card.style.top = Math.round(top) + 'px';
  }

  /* ---------------------------------------------------------------- rendering */

  function errorTitle(code) {
    switch (code) {
      case 'NO_KEY': return 'Missing API key';
      case 'AUTH': return 'Invalid key';
      case 'RATE': return 'Too many requests';
      case 'FREE_LIMIT': return 'Free limit reached';
      case 'TOO_LONG': return 'Text too long';
      case 'NETWORK': return 'No connection';
      case 'BILLING': return 'Credit exhausted';
      case 'EMPTY_OUTPUT': return 'No translation';
      case 'EMPTY': return 'No text';
      default: return 'Translation failed';
    }
  }

  function renderCard() {
    if (!state) return;
    const s = state;
    const lang = S.languageByCode(s.targetLang);
    els.langName.textContent = lang.native;
    els.langBtn.hidden = s.status === 'applied';

    const loading = s.status === 'loading';
    const streaming = s.status === 'streaming';
    const done = s.status === 'done';
    const error = s.status === 'error';
    const applied = s.status === 'applied';

    els.skeleton.hidden = !loading;
    els.result.hidden = !(streaming || done);
    els.result.classList.toggle('v-streaming', streaming);
    if (streaming || done) els.result.textContent = s.translation;

    els.error.hidden = !error;
    if (error && s.error) {
      els.errorTitle.textContent = s.error.title;
      els.errorText.textContent = s.error.text;
    }

    els.applied.hidden = !applied;

    els.copyBtn.hidden = !(done || applied);
    els.replaceBtn.hidden = !(done && s.selection.replaceable);
    els.undoBtn.hidden = !applied;
    els.retryBtn.hidden = !(error && s.error && s.error.retry !== false);

    const copyPrimary = done && !s.selection.replaceable;
    els.copyBtn.classList.toggle('v-btn-primary', copyPrimary);
    els.copyBtn.classList.toggle('v-btn-ghost', !copyPrimary);

    if (!copyResetTimer) els.copyBtn.textContent = 'Copy';

    if (loading) els.meta.textContent = 'Translating…';
    else if (error) els.meta.textContent = '';
    else els.meta.textContent = s.metaLabel || '';
    els.meta.title = els.meta.textContent;
  }

  function flashMeta(text) {
    if (!state) return;
    window.clearTimeout(metaResetTimer);
    els.meta.textContent = text;
    els.meta.title = text;
    metaResetTimer = window.setTimeout(() => { metaResetTimer = 0; renderCard(); }, 2400);
  }

  /* ---------------------------------------------------------------- language menu */

  function buildLangMenu() {
    els.langMenu.innerHTML = '';
    LANGS.forEach((lang) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'v-lang-item';
      btn.dataset.code = lang.code;
      btn.setAttribute('role', 'option');
      const name = document.createElement('span');
      name.textContent = lang.native;
      const check = document.createElement('span');
      check.className = 'v-check';
      check.textContent = '✓';
      btn.appendChild(name);
      btn.appendChild(check);
      els.langMenu.appendChild(btn);
    });
  }

  function syncLangMenu() {
    const code = state ? state.targetLang : settings.targetLang;
    const items = els.langMenu.querySelectorAll('.v-lang-item');
    items.forEach((item) => item.setAttribute('aria-selected', item.dataset.code === code ? 'true' : 'false'));
  }

  function openLangMenu() {
    syncLangMenu();
    els.langMenu.hidden = false;
    els.langBtn.setAttribute('aria-expanded', 'true');
  }

  function closeLangMenu() {
    els.langMenu.hidden = true;
    els.langBtn.setAttribute('aria-expanded', 'false');
  }

  function chooseLanguage(code) {
    closeLangMenu();
    if (!state || state.targetLang === code) return;
    state.targetLang = code;
    requestTranslation();
  }

  /* ---------------------------------------------------------------- translation lifecycle */

  function stopPort() {
    if (!activePort) return;
    const port = activePort;
    activePort = null;
    try { port.disconnect(); } catch (_) { /* ignore */ }
  }

  function finishPort(port) {
    if (activePort === port) activePort = null;
    try { port.disconnect(); } catch (_) { /* ignore */ }
  }

  function startTranslation(selection, targetLang) {
    hidePill();
    anchorRect = selection.rect;
    anchorPlacement = null;
    state = {
      selection: selection,
      originalText: selection.text,
      targetLang: targetLang || settings.targetLang || 'en',
      status: 'loading',
      translation: '',
      metaLabel: '',
      error: null,
      appliedStart: 0,
      appliedEnd: 0
    };
    closeLangMenu();
    els.card.hidden = false;
    requestTranslation();
  }

  function requestTranslation() {
    if (!state) return;
    stopPort();
    window.clearTimeout(copyResetTimer);
    copyResetTimer = 0;
    window.clearTimeout(metaResetTimer);
    metaResetTimer = 0;
    els.copyBtn.textContent = 'Copy';

    state.status = 'loading';
    state.translation = '';
    state.error = null;
    renderCard();
    positionCard();

    const port = chrome.runtime.connect({ name: 'verso-translate' });
    activePort = port;

    port.onMessage.addListener((msg) => {
      if (activePort !== port || !state) return;
      if (!msg || typeof msg.type !== 'string') return;

      if (msg.type === 'start') {
        state.metaLabel = (msg.modelName || '') + (msg.effortLabel ? ' · ' + msg.effortLabel : '');
        if (state.status === 'loading') renderCard();
        return;
      }
      if (msg.type === 'delta') {
        if (state.status === 'loading') {
          state.status = 'streaming';
          renderCard();
        }
        state.translation += msg.text || '';
        els.result.textContent = state.translation;
        positionCard();
        return;
      }
      if (msg.type === 'done') {
        state.status = 'done';
        state.translation = msg.text || state.translation;
        state.metaLabel = (msg.modelName || '') + (msg.effortLabel ? ' · ' + msg.effortLabel : '');
        renderCard();
        positionCard();
        finishPort(port);
        return;
      }
      if (msg.type === 'error') {
        state.status = 'error';
        state.error = {
          title: errorTitle(msg.code),
          text: msg.message || 'Unexpected error.',
          retry: msg.code !== 'NO_KEY' && msg.code !== 'EMPTY'
        };
        renderCard();
        positionCard();
        finishPort(port);
      }
    });

    port.onDisconnect.addListener(() => {
      if (activePort !== port) return;
      activePort = null;
      if (state && (state.status === 'loading' || state.status === 'streaming')) {
        state.status = 'error';
        state.error = { title: 'Connection interrupted', text: 'The service closed before finishing. Try again.', retry: true };
        renderCard();
        positionCard();
      }
    });

    try {
      port.postMessage({ type: 'translate', text: state.originalText, targetLang: state.targetLang });
    } catch (_) {
      activePort = null;
      state.status = 'error';
      state.error = { title: 'Extension unavailable', text: 'Reload the page and try again.', retry: false };
      renderCard();
      positionCard();
    }
  }

  function closeCard() {
    stopPort();
    window.clearTimeout(copyResetTimer);
    copyResetTimer = 0;
    window.clearTimeout(metaResetTimer);
    metaResetTimer = 0;
    if (els.card) els.card.hidden = true;
    if (els.langMenu) els.langMenu.hidden = true;
    if (els.langBtn) els.langBtn.setAttribute('aria-expanded', 'false');
    state = null;
    anchorRect = null;
    anchorPlacement = null;
  }

  /* ---------------------------------------------------------------- replace & undo */

  function replaceInEditable(sel, text) {
    const el = sel.el;
    if (!el || !el.isConnected) return false;
    try { el.focus({ preventScroll: true }); } catch (_) { el.focus(); }

    const cur = window.getSelection();
    let rangeOk = false;
    try {
      rangeOk = !!(cur && cur.rangeCount > 0 && !cur.isCollapsed && el.contains(cur.anchorNode) && el.contains(cur.focusNode));
    } catch (_) { rangeOk = false; }
    if (!rangeOk && cur && sel.range) {
      try {
        cur.removeAllRanges();
        cur.addRange(sel.range.cloneRange());
        rangeOk = true;
      } catch (_) { rangeOk = false; }
    }
    if (!rangeOk) return false;

    let ok = false;
    try { ok = document.execCommand('insertText', false, text); } catch (_) { ok = false; }
    if (ok) return true;

    try {
      const range = cur.getRangeAt(0);
      range.deleteContents();
      const node = document.createTextNode(text);
      range.insertNode(node);
      range.setStartAfter(node);
      range.collapse(true);
      cur.removeAllRanges();
      cur.addRange(range);
      el.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText', data: text }));
      return true;
    } catch (_) {
      return false;
    }
  }

  function replaceInField(sel, text) {
    const el = sel.el;
    if (!el || !el.isConnected || el.readOnly || el.disabled) return false;
    try { el.focus({ preventScroll: true }); } catch (_) { el.focus(); }

    let start = -1;
    let end = -1;
    if (el.value.slice(sel.start, sel.end) === state.originalText) {
      start = sel.start;
      end = sel.end;
    } else if (typeof el.selectionStart === 'number' && el.selectionEnd > el.selectionStart) {
      start = el.selectionStart;
      end = el.selectionEnd;
    }
    if (start < 0) return false;

    try {
      el.setRangeText(text, start, end, 'end');
    } catch (_) {
      return false;
    }
    state.appliedStart = start;
    state.appliedEnd = start + text.length;
    el.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText', data: text }));
    return true;
  }

  function applyReplace() {
    if (!state || state.status !== 'done' || !state.selection.replaceable) return;
    const sel = state.selection;
    const translation = state.translation;
    let ok = false;
    if (sel.kind === 'contenteditable') ok = replaceInEditable(sel, translation);
    else if (sel.kind === 'input' || sel.kind === 'textarea') ok = replaceInField(sel, translation);
    if (!ok) {
      flashMeta('Cannot replace here: use Copy.');
      return;
    }
    state.status = 'applied';
    renderCard();
    positionCard();
  }

  function undoReplace() {
    if (!state || state.status !== 'applied') return;
    const sel = state.selection;
    let ok = false;

    if (sel.kind === 'contenteditable') {
      const el = sel.el;
      if (el && el.isConnected) {
        try { el.focus({ preventScroll: true }); } catch (_) { /* ignore */ }
        try { ok = document.execCommand('undo'); } catch (_) { ok = false; }
      }
    } else if (sel.kind === 'input' || sel.kind === 'textarea') {
      const el = sel.el;
      const s = state.appliedStart;
      const e = state.appliedEnd;
      if (el && el.isConnected && el.value.slice(s, e) === state.translation) {
        try {
          el.focus({ preventScroll: true });
          el.setRangeText(state.originalText, s, e, 'end');
          el.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText', data: state.originalText }));
          ok = true;
        } catch (_) { ok = false; }
      }
    }

    if (ok) closeCard();
    else flashMeta('Undo failed: press Cmd+Z in the field.');
  }

  /* ---------------------------------------------------------------- clipboard */

  async function copyText(text) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch (_) {
      try {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.setAttribute('readonly', '');
        ta.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0;';
        document.documentElement.appendChild(ta);
        ta.select();
        const ok = document.execCommand('copy');
        ta.remove();
        return ok;
      } catch (_) {
        return false;
      }
    }
  }

  async function handleCopy() {
    if (!state || !state.translation) return;
    const ok = await copyText(state.translation);
    if (!ok) {
      flashMeta('Copy failed: select the text and copy it manually.');
      return;
    }
    els.copyBtn.textContent = 'Copied ✓';
    window.clearTimeout(copyResetTimer);
    copyResetTimer = window.setTimeout(() => {
      copyResetTimer = 0;
      els.copyBtn.textContent = 'Copy';
    }, 1600);
  }

  /* ---------------------------------------------------------------- document events */

  function isOurs(event) {
    const path = typeof event.composedPath === 'function' ? event.composedPath() : [];
    return path.indexOf(host) !== -1;
  }

  function scheduleSelectionCheck() {
    window.setTimeout(() => {
      if (!els.card || !els.card.hidden) return;
      const sel = captureSelection();
      if (sel) {
        lastSelection = sel;
        showPill(sel);
      } else {
        hidePill();
      }
    }, 0);
  }

  function onDocMouseDown(event) {
    if (isOurs(event)) return;
    hidePill();
    if (els.card && !els.card.hidden) closeCard();
  }

  function onDocMouseUp(event) {
    if (isOurs(event)) return;
    scheduleSelectionCheck();
  }

  function onDocKeyUp(event) {
    if (isOurs(event)) return;
    if (event.key === 'Shift' || event.shiftKey) scheduleSelectionCheck();
  }

  function onDocKeyDown(event) {
    if (event.key !== 'Escape') return;
    if (els.langMenu && !els.langMenu.hidden) {
      closeLangMenu();
      event.stopPropagation();
      return;
    }
    if (els.card && !els.card.hidden) {
      closeCard();
      event.stopPropagation();
      return;
    }
    if (els.pill && !els.pill.hidden) hidePill();
  }

  function onDocScroll(event) {
    if (isOurs(event)) return;
    hidePill();
    if (els.card && !els.card.hidden) closeCard();
  }

  function onDocResize() {
    hidePill();
    if (els.card && !els.card.hidden) closeCard();
  }

  /* ---------------------------------------------------------------- mount */

  function mount() {
    if (document.getElementById(HOST_ID)) return;
    host = document.createElement('div');
    host.id = HOST_ID;
    host.style.cssText = 'position:fixed!important;left:0!important;top:0!important;width:0!important;height:0!important;z-index:2147483647!important;pointer-events:none!important;';
    shadow = host.attachShadow({ mode: 'open' });
    shadow.innerHTML = buildMarkup();

    try {
      const sheet = new CSSStyleSheet();
      sheet.replaceSync(CSS);
      shadow.adoptedStyleSheets = [sheet];
    } catch (_) {
      const style = document.createElement('style');
      style.textContent = CSS;
      shadow.appendChild(style);
    }

    const q = (sel) => shadow.querySelector(sel);
    els = {
      pill: q('.v-pill'),
      pillLang: q('.v-pill-lang'),
      card: q('.v-card'),
      langBtn: q('.v-lang-btn'),
      langName: q('.v-lang-name'),
      langMenu: q('.v-lang-menu'),
      closeBtn: q('.v-close'),
      result: q('.v-result'),
      skeleton: q('.v-skeleton'),
      error: q('.v-error'),
      errorTitle: q('.v-error-title'),
      errorText: q('.v-error-text'),
      applied: q('.v-applied'),
      copyBtn: q('[data-act="copy"]'),
      replaceBtn: q('[data-act="replace"]'),
      undoBtn: q('[data-act="undo"]'),
      retryBtn: q('[data-act="retry"]'),
      meta: q('.v-meta')
    };

    buildLangMenu();

    // Keep focus and the selection where they are: the pill and the card must never blur the editor.
    els.pill.addEventListener('mousedown', (e) => e.preventDefault());
    els.card.addEventListener('mousedown', (e) => e.preventDefault());

    els.pill.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (lastSelection) startTranslation(lastSelection);
    });

    els.closeBtn.addEventListener('click', (e) => {
      e.preventDefault();
      closeCard();
    });

    els.langBtn.addEventListener('click', (e) => {
      e.preventDefault();
      if (els.langMenu.hidden) openLangMenu();
      else closeLangMenu();
    });

    els.langMenu.addEventListener('click', (e) => {
      const item = e.target && e.target.closest ? e.target.closest('.v-lang-item') : null;
      if (!item) return;
      e.preventDefault();
      chooseLanguage(item.dataset.code);
    });

    els.card.addEventListener('click', (e) => {
      const btn = e.target && e.target.closest ? e.target.closest('button[data-act]') : null;
      if (btn) {
        e.preventDefault();
        const act = btn.dataset.act;
        if (act === 'copy') handleCopy();
        else if (act === 'replace') applyReplace();
        else if (act === 'undo') undoReplace();
        else if (act === 'retry') requestTranslation();
        return;
      }
      // A click elsewhere inside the card closes the open language menu.
      if (e.target && e.target.closest && (e.target.closest('.v-lang-btn') || e.target.closest('.v-lang-menu'))) return;
      if (!els.langMenu.hidden) closeLangMenu();
    });

    (document.documentElement || document.body).appendChild(host);

    document.addEventListener('mousedown', onDocMouseDown, true);
    document.addEventListener('mouseup', onDocMouseUp, true);
    document.addEventListener('keyup', onDocKeyUp, true);
    document.addEventListener('keydown', onDocKeyDown, true);
    document.addEventListener('scroll', onDocScroll, true);
    window.addEventListener('resize', onDocResize, true);
  }

  /* ---------------------------------------------------------------- extension wiring */

  function applySettings(next) {
    if (next && typeof next === 'object') settings = Object.assign({}, settings, next);
    if (!settings.pillEnabled) hidePill();
  }

  if (typeof chrome !== 'undefined' && chrome.runtime) {
    chrome.runtime.onMessage.addListener((msg) => {
      if (!msg || msg.type !== 'verso-translate-selection') return;
      const sel = captureSelection();
      if (sel) {
        lastSelection = sel;
        startTranslation(sel);
      }
    });
  }

  if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
    chrome.storage.local.get('settings').then((res) => {
      applySettings(res && res.settings);
    }).catch(() => {});
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area === 'local' && changes.settings) applySettings(changes.settings.newValue);
    });
  }

  mount();
})();
