/* Verso — popup: onboarding, settings and model/effort pickers. */
(() => {
  'use strict';

  const S = globalThis.VersoShared;
  const { LANGUAGES, FALLBACK_MODELS, DEFAULT_SETTINGS, EFFORT_LABELS, EFFORT_HINTS, CATALOG_VERSION } = S;
  const COPY_COMMAND = 'jq -r \'.\"opencode-go\".key\' ~/.local/share/opencode/auth.json | pbcopy';
  const REFRESH_TTL_MS = 12 * 60 * 60 * 1000;

  const $ = (id) => document.getElementById(id);

  let settings = Object.assign({}, DEFAULT_SETTINGS);
  let catalog = fallbackCatalog();
  let refreshing = false;
  let authError = false;
  let catalogNote = null;
  const combo = { open: false, query: '', activeId: null, flat: [] };

  function fallbackCatalog() {
    return { version: CATALOG_VERSION, models: FALLBACK_MODELS.slice(), fetchedAt: 0, source: 'fallback' };
  }

  /* ---------------------------------------------------------------- views */

  function showView(view) {
    document.body.dataset.view = view;
    $('loading').hidden = view !== 'loading';
    $('onboarding').hidden = view !== 'onboarding';
    $('settings').hidden = view !== 'settings';
  }

  /* ---------------------------------------------------------------- data helpers */

  function saveSettings(patch) {
    if (patch) settings = Object.assign({}, settings, patch);
    return chrome.storage.local.set({ settings: settings }).catch(() => {});
  }

  function defaultEffort(efforts) {
    for (const pref of ['low', 'medium', 'high']) {
      if (efforts.includes(pref)) return pref;
    }
    return efforts[0] || '';
  }

  /** Keep settings.effort consistent with the selected model's supported efforts. Returns true when changed. */
  function normalizeEffort() {
    const entry = catalog.models.find((m) => m.id === settings.model);
    const efforts = entry ? entry.efforts : [];
    if (!efforts.length) {
      if (settings.effort === '') return false;
      settings.effort = '';
      return true;
    }
    if (!efforts.includes(settings.effort)) {
      settings.effort = defaultEffort(efforts);
      return true;
    }
    return false;
  }

  function timeAgo(ts) {
    const seconds = Math.max(0, Math.round((Date.now() - ts) / 1000));
    if (seconds < 60) return 'now';
    const minutes = Math.round(seconds / 60);
    if (minutes < 60) return minutes + ' min ago';
    const hours = Math.round(minutes / 60);
    if (hours < 24) return hours + ' h ago';
    return Math.round(hours / 24) + ' d ago';
  }

  /* ---------------------------------------------------------------- rendering */

  function renderAll() {
    renderStatus();
    renderLanguage();
    renderPillToggle();
    renderModels();
    renderEffort();
    renderKey();
  }

  function renderStatus() {
    const status = $('status');
    status.classList.toggle('bad', authError);
    $('status-text').textContent = authError ? 'Check key' : 'Connected';
  }

  function buildLanguageSelect() {
    const select = $('lang-select');
    select.innerHTML = '';
    LANGUAGES.forEach((lang) => {
      const option = document.createElement('option');
      option.value = lang.code;
      option.textContent = lang.label === lang.native ? lang.label : lang.label + ' · ' + lang.native;
      select.appendChild(option);
    });
  }

  function renderLanguage() {
    const select = $('lang-select');
    select.value = settings.targetLang;
    if (select.value !== settings.targetLang) select.value = 'en';
  }

  function renderPillToggle() {
    $('pill-toggle').checked = !!settings.pillEnabled;
  }

  function renderModels() {
    const models = catalog.models;
    const entry = models.find((m) => m.id === settings.model);
    $('model-value').textContent = entry ? entry.name : settings.model + ' (not in catalog)';
    $('model-free-tag').hidden = !(entry && entry.free);
    $('model-trigger').title = entry ? entry.name : settings.model;
    $('model-count').textContent = models.length + (models.length === 1 ? ' model' : ' models');

    if (combo.open) renderModelOptions();

    const msg = $('catalog-msg');
    if (catalogNote) {
      msg.textContent = catalogNote.text;
      msg.className = 'fine ' + (catalogNote.kind || '');
    } else {
      const when = catalog.source === 'live' && catalog.fetchedAt
        ? 'catalog updated ' + timeAgo(catalog.fetchedAt)
        : 'built-in catalog';
      msg.textContent = settings.model + ' · ' + when;
      msg.className = 'fine';
    }
  }

  /* ---------------------------------------------------------------- model combobox */

  function filteredModels() {
    const q = combo.query.trim().toLowerCase();
    const all = catalog.models.filter((m) => !q || (m.name + ' ' + m.id).toLowerCase().includes(q));
    return { free: all.filter((m) => m.free), paid: all.filter((m) => !m.free) };
  }

  function renderModelOptions() {
    const list = $('model-listbox');
    const groups = filteredModels();
    const flat = [];
    list.innerHTML = '';

    [['Free', groups.free], ['OpenCode Go', groups.paid]].forEach(([label, items]) => {
      if (!items.length) return;
      const head = document.createElement('div');
      head.className = 'combo-group';
      head.textContent = label;
      const count = document.createElement('span');
      count.className = 'group-count';
      count.textContent = String(items.length);
      head.appendChild(count);
      list.appendChild(head);

      items.forEach((m) => {
        flat.push(m);
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'combo-option';
        btn.id = 'model-opt-' + flat.length;
        btn.dataset.model = m.id;
        btn.setAttribute('role', 'option');
        btn.setAttribute('aria-selected', m.id === settings.model ? 'true' : 'false');
        const name = document.createElement('span');
        name.className = 'co-name';
        name.textContent = m.name;
        const check = document.createElement('span');
        check.className = 'co-check';
        check.textContent = '✓';
        btn.append(name, check);
        list.appendChild(btn);
      });
    });

    combo.flat = flat;
    if (!flat.some((m) => m.id === combo.activeId)) {
      const selected = flat.find((m) => m.id === settings.model);
      combo.activeId = selected ? selected.id : (flat[0] ? flat[0].id : null);
    }
    list.hidden = flat.length === 0;
    $('model-empty').hidden = flat.length > 0;
    syncComboActive();
  }

  function syncComboActive() {
    const search = $('model-search');
    const options = $('model-listbox').querySelectorAll('.combo-option');
    options.forEach((opt) => {
      const active = opt.dataset.model === combo.activeId;
      opt.classList.toggle('active', active);
      if (active) {
        search.setAttribute('aria-activedescendant', opt.id);
        opt.scrollIntoView({ block: 'nearest' });
      }
    });
    if (!combo.activeId) search.removeAttribute('aria-activedescendant');
  }

  function openModelCombo() {
    combo.open = true;
    combo.query = '';
    combo.activeId = settings.model;
    $('model-search').value = '';
    $('model-search-clear').hidden = true;
    $('model-panel').hidden = false;
    $('model-trigger').setAttribute('aria-expanded', 'true');
    renderModelOptions();
    $('model-search').focus();
  }

  function closeModelCombo(focusTrigger) {
    if (!combo.open) return;
    combo.open = false;
    $('model-panel').hidden = true;
    $('model-trigger').setAttribute('aria-expanded', 'false');
    $('model-search').removeAttribute('aria-activedescendant');
    if (focusTrigger) $('model-trigger').focus();
  }

  function moveComboActive(delta) {
    const len = combo.flat.length;
    if (!len) return;
    let index = combo.flat.findIndex((m) => m.id === combo.activeId);
    if (index === -1) index = delta > 0 ? -1 : len;
    combo.activeId = combo.flat[(index + delta + len) % len].id;
    syncComboActive();
  }

  function onModelSearchInput() {
    combo.query = $('model-search').value;
    $('model-search-clear').hidden = !combo.query;
    combo.activeId = null;
    renderModelOptions();
  }

  async function selectModel(id) {
    closeModelCombo(true);
    if (!id || id === settings.model) return;
    settings.model = id;
    const entry = catalog.models.find((m) => m.id === id);
    const efforts = entry ? entry.efforts : [];
    if (!efforts.length) settings.effort = '';
    else if (!efforts.includes(settings.effort)) settings.effort = defaultEffort(efforts);
    await saveSettings();
    renderModels();
    renderEffort();
  }

  function renderEffort() {
    const entry = catalog.models.find((m) => m.id === settings.model);
    const efforts = entry ? entry.efforts : [];
    $('effort-wrap').hidden = efforts.length === 0;

    const group = $('effort-group');
    group.innerHTML = '';
    efforts.forEach((effort) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'seg-btn';
      btn.dataset.effort = effort;
      btn.textContent = EFFORT_LABELS[effort] || effort;
      btn.title = EFFORT_HINTS[effort] || '';
      btn.setAttribute('aria-pressed', effort === settings.effort ? 'true' : 'false');
      group.appendChild(btn);
    });
    $('effort-hint').textContent = efforts.length ? (EFFORT_HINTS[settings.effort] || '') : '';
  }

  function renderKey() {
    const input = $('key-input');
    input.value = settings.apiKey;
    input.type = 'password';
    $('key-eye').textContent = 'Show';
    $('key-eye').setAttribute('aria-label', 'Show key');
    $('key-save').disabled = true;
    setKeyMsg('Stays in this browser only.', '');
  }

  function setKeyMsg(text, kind) {
    const msg = $('key-msg');
    msg.textContent = text;
    msg.className = 'fine' + (kind ? ' ' + kind : '');
  }

  function setOnbError(text) {
    const el = $('onb-err');
    el.hidden = !text;
    el.textContent = text || '';
  }

  /* ---------------------------------------------------------------- catalog refresh */

  function setRefreshing(value) {
    refreshing = value;
    const btn = $('refresh-btn');
    btn.classList.toggle('spin', value);
    btn.disabled = value;
  }

  async function refreshCatalog() {
    if (!settings.apiKey) return { ok: false, code: 'NO_KEY', message: 'Missing key.' };
    setRefreshing(true);
    let res = null;
    try {
      res = await chrome.runtime.sendMessage({ type: 'refresh-models' });
    } catch (_) {
      res = null;
    }
    setRefreshing(false);
    if (res && res.ok) {
      catalog = res.catalog;
      authError = false;
      catalogNote = null;
      return res;
    }
    if (!res) return { ok: false, code: 'NO_RESPONSE', message: 'No response from the service.' };
    if (res.code === 'AUTH') authError = true;
    return res;
  }

  async function refreshIfStale() {
    if (!settings.apiKey) return;
    const age = Date.now() - (catalog.fetchedAt || 0);
    if (catalog.source === 'live' && age < REFRESH_TTL_MS) return;

    const res = await refreshCatalog();
    if (res.ok) {
      if (normalizeEffort()) await saveSettings();
      renderAll();
    } else if (res.code === 'AUTH') {
      renderAll();
      setKeyMsg('The saved key is no longer valid. Paste a new one and save.', 'bad');
    } else {
      catalogNote = { text: 'Built-in catalog: refresh failed.', kind: 'warn' };
      renderAll();
    }
  }

  async function onRefreshClick() {
    if (refreshing) return;
    const res = await refreshCatalog();
    if (normalizeEffort()) await saveSettings();
    if (res.ok) {
      renderAll();
    } else if (res.code === 'AUTH') {
      renderAll();
      setKeyMsg('Invalid key: check it and save it again.', 'bad');
    } else {
      catalogNote = { text: 'Refresh failed: using the built-in catalog.', kind: 'warn' };
      renderAll();
    }
  }

  /* ---------------------------------------------------------------- shortcut */

  async function loadShortcut() {
    let shortcut = '';
    try {
      const commands = await chrome.commands.getAll();
      const cmd = commands.find((c) => c.name === 'translate-selection');
      shortcut = (cmd && cmd.shortcut) || '';
    } catch (_) {
      shortcut = '';
    }
    renderKeys(shortcut);
  }

  function renderKeys(shortcut) {
    const wrap = $('keys');
    wrap.innerHTML = '';
    if (!shortcut) {
      const empty = document.createElement('span');
      empty.className = 'keys-empty';
      empty.textContent = 'Not assigned';
      wrap.appendChild(empty);
      return;
    }
    const tokens = shortcut.indexOf('+') !== -1 ? shortcut.split('+') : Array.from(shortcut);
    const symbols = {
      Alt: '⌥', Option: '⌥', Shift: '⇧', Ctrl: '⌃', Control: '⌃', Command: '⌘', MacCtrl: '⌃',
      '⌥': '⌥', '⇧': '⇧', '⌃': '⌃', '⌘': '⌘'
    };
    tokens.forEach((raw) => {
      const token = raw.trim();
      if (!token) return;
      const kbd = document.createElement('kbd');
      kbd.textContent = symbols[token] || (token.length === 1 ? token.toUpperCase() : token);
      wrap.appendChild(kbd);
    });
  }

  /* ---------------------------------------------------------------- onboarding handlers */

  async function onOnbSubmit(event) {
    event.preventDefault();
    const key = $('onb-key').value.trim();
    if (!key) {
      setOnbError('Paste your key to continue.');
      return;
    }
    setOnbError('');
    const submit = $('onb-submit');
    submit.disabled = true;
    submit.textContent = 'Checking key…';

    settings.apiKey = key;
    await saveSettings();
    const res = await refreshCatalog();

    submit.disabled = false;
    submit.innerHTML = 'Start translating <span aria-hidden="true">→</span>';

    if (res.ok) {
      if (normalizeEffort()) await saveSettings();
      showView('settings');
      renderAll();
      return;
    }
    if (res.code === 'AUTH') {
      settings.apiKey = '';
      await saveSettings();
      setOnbError('Invalid key: check that you copied all of it.');
      return;
    }
    // Network hiccup: keep the key and open settings with the built-in catalog.
    catalogNote = { text: 'Built-in catalog: refresh failed (network?).', kind: 'warn' };
    if (normalizeEffort()) await saveSettings();
    showView('settings');
    renderAll();
  }

  async function onCopyCommand() {
    const btn = $('copy-cmd');
    let ok = false;
    try {
      await navigator.clipboard.writeText(COPY_COMMAND);
      ok = true;
    } catch (_) {
      ok = false;
    }
    btn.textContent = ok ? 'Copied ✓' : 'Copy manually';
    window.setTimeout(() => { btn.textContent = 'Copy'; }, 1700);
  }

  function toggleVisibility(inputId, buttonId) {
    const input = $(inputId);
    const btn = $(buttonId);
    const show = input.type === 'password';
    input.type = show ? 'text' : 'password';
    btn.textContent = show ? 'Hide' : 'Show';
    btn.setAttribute('aria-label', show ? 'Hide key' : 'Show key');
  }

  /* ---------------------------------------------------------------- settings handlers */

  async function onKeySave() {
    const key = $('key-input').value.trim();
    if (!key) {
      setKeyMsg('Paste a key to continue.', 'bad');
      return;
    }
    settings.apiKey = key;
    await saveSettings();
    const res = await refreshCatalog();
    if (res.ok && normalizeEffort()) await saveSettings();
    renderAll();
    if (res.ok) {
      setKeyMsg('Key verified. Catalog updated.', 'ok');
    } else if (res.code === 'AUTH') {
      setKeyMsg('Invalid key. Check it and try again.', 'bad');
    } else {
      catalogNote = { text: 'Key saved, but the catalog could not be refreshed.', kind: 'warn' };
      renderModels();
      setKeyMsg('Key saved. The built-in catalog stays in use.', 'warn');
    }
  }

  function onEditShortcut() {
    try {
      const result = chrome.tabs.create({ url: 'chrome://extensions/shortcuts' });
      if (result && typeof result.catch === 'function') {
        result.catch(() => {
          catalogNote = { text: 'Open brave://extensions/shortcuts to change the shortcut.', kind: 'warn' };
          renderModels();
        });
      }
    } catch (_) {
      catalogNote = { text: 'Open brave://extensions/shortcuts to change the shortcut.', kind: 'warn' };
      renderModels();
    }
  }

  /* ---------------------------------------------------------------- wiring */

  function bindEvents() {
    $('onb-form').addEventListener('submit', onOnbSubmit);
    $('onb-key').addEventListener('input', () => { if ($('onb-key').value.trim()) setOnbError(''); });
    $('onb-eye').addEventListener('click', () => toggleVisibility('onb-key', 'onb-eye'));
    $('copy-cmd').addEventListener('click', onCopyCommand);

    $('lang-select').addEventListener('change', async (e) => {
      settings.targetLang = e.target.value;
      await saveSettings();
    });

    $('pill-toggle').addEventListener('change', async (e) => {
      settings.pillEnabled = e.target.checked;
      await saveSettings();
    });

    $('model-trigger').addEventListener('click', () => {
      if (combo.open) closeModelCombo(false);
      else openModelCombo();
    });
    $('model-trigger').addEventListener('keydown', (e) => {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        if (!combo.open) openModelCombo();
      } else if (e.key === 'Escape' && combo.open) {
        e.preventDefault();
        closeModelCombo(true);
      }
    });
    $('model-search').addEventListener('input', onModelSearchInput);
    $('model-search-clear').addEventListener('click', () => {
      $('model-search').value = '';
      onModelSearchInput();
      $('model-search').focus();
    });
    $('model-search').addEventListener('keydown', (e) => {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        moveComboActive(1);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        moveComboActive(-1);
      } else if (e.key === 'Enter') {
        e.preventDefault();
        if (combo.activeId) selectModel(combo.activeId);
      } else if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        closeModelCombo(true);
      } else if (e.key === 'Tab') {
        closeModelCombo(false);
      }
    });
    $('model-listbox').addEventListener('click', (e) => {
      const opt = e.target && e.target.closest ? e.target.closest('.combo-option') : null;
      if (opt) selectModel(opt.dataset.model);
    });
    $('model-listbox').addEventListener('mousemove', (e) => {
      const opt = e.target && e.target.closest ? e.target.closest('.combo-option') : null;
      if (opt && opt.dataset.model !== combo.activeId) {
        combo.activeId = opt.dataset.model;
        syncComboActive();
      }
    });
    document.addEventListener('click', (e) => {
      if (!combo.open) return;
      const root = $('model-combo');
      if (root && !root.contains(e.target)) closeModelCombo(false);
    });

    $('effort-group').addEventListener('click', async (e) => {
      const btn = e.target && e.target.closest ? e.target.closest('button[data-effort]') : null;
      if (!btn) return;
      settings.effort = btn.dataset.effort;
      await saveSettings();
      renderEffort();
    });

    $('refresh-btn').addEventListener('click', onRefreshClick);
    $('edit-shortcut').addEventListener('click', onEditShortcut);

    $('key-input').addEventListener('input', () => {
      const value = $('key-input').value.trim();
      $('key-save').disabled = !value || value === settings.apiKey;
    });
    $('key-eye').addEventListener('click', () => toggleVisibility('key-input', 'key-eye'));
    $('key-save').addEventListener('click', onKeySave);
  }

  /* ---------------------------------------------------------------- init */

  async function init() {
    buildLanguageSelect();
    bindEvents();

    let store = {};
    try {
      store = await chrome.storage.local.get(['settings', 'catalog']);
    } catch (_) {
      store = {};
    }
    settings = Object.assign({}, DEFAULT_SETTINGS, store.settings || {});
    catalog = (store.catalog && store.catalog.version === CATALOG_VERSION && Array.isArray(store.catalog.models) && store.catalog.models.length)
      ? store.catalog
      : fallbackCatalog();

    loadShortcut();

    if (!settings.apiKey) {
      showView('onboarding');
      return;
    }
    showView('settings');
    renderAll();
    refreshIfStale();
  }

  init();
})();
