/* Verso — popup: onboarding, settings and model/effort pickers. */
(() => {
  'use strict';

  const S = globalThis.VersoShared;
  const { LANGUAGES, FALLBACK_MODELS, DEFAULT_SETTINGS, EFFORT_LABELS, EFFORT_HINTS } = S;
  const COPY_COMMAND = 'jq -r \'.\"opencode-go\".key\' ~/.local/share/opencode/auth.json | pbcopy';
  const REFRESH_TTL_MS = 12 * 60 * 60 * 1000;

  const $ = (id) => document.getElementById(id);

  let settings = Object.assign({}, DEFAULT_SETTINGS);
  let catalog = fallbackCatalog();
  let refreshing = false;
  let authError = false;
  let catalogNote = null;

  function fallbackCatalog() {
    return { models: FALLBACK_MODELS.slice(), fetchedAt: 0, source: 'fallback' };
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
    if (seconds < 60) return 'ora';
    const minutes = Math.round(seconds / 60);
    if (minutes < 60) return minutes + ' min fa';
    const hours = Math.round(minutes / 60);
    if (hours < 24) return hours + ' h fa';
    return Math.round(hours / 24) + ' g fa';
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
    $('status-text').textContent = authError ? 'Chiave da controllare' : 'Collegato';
  }

  function buildLanguageSelect() {
    const select = $('lang-select');
    select.innerHTML = '';
    LANGUAGES.forEach((lang) => {
      const option = document.createElement('option');
      option.value = lang.code;
      option.textContent = lang.it === lang.native ? lang.it : lang.it + ' · ' + lang.native;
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
    const select = $('model-select');
    const models = catalog.models;
    select.innerHTML = '';
    models.forEach((model) => {
      const option = document.createElement('option');
      option.value = model.id;
      option.textContent = model.name;
      select.appendChild(option);
    });
    if (!models.some((m) => m.id === settings.model)) {
      const option = document.createElement('option');
      option.value = settings.model;
      option.textContent = settings.model + ' (non in catalogo)';
      select.appendChild(option);
    }
    select.value = settings.model;
    $('model-count').textContent = models.length + (models.length === 1 ? ' modello' : ' modelli');

    const msg = $('catalog-msg');
    if (catalogNote) {
      msg.textContent = catalogNote.text;
      msg.className = 'fine ' + (catalogNote.kind || '');
    } else {
      const when = catalog.source === 'live' && catalog.fetchedAt
        ? 'catalogo aggiornato ' + timeAgo(catalog.fetchedAt)
        : 'catalogo integrato';
      msg.textContent = settings.model + ' · ' + when;
      msg.className = 'fine';
    }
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
    $('key-eye').textContent = 'Mostra';
    $('key-eye').setAttribute('aria-label', 'Mostra chiave');
    $('key-save').disabled = true;
    setKeyMsg('Resta solo in questo browser.', '');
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
    if (!settings.apiKey) return { ok: false, code: 'NO_KEY', message: 'Manca la chiave.' };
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
    if (!res) return { ok: false, code: 'NO_RESPONSE', message: 'Nessuna risposta dal servizio.' };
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
      setKeyMsg('La chiave salvata non è più valida. Incollane una nuova e salva.', 'bad');
    } else {
      catalogNote = { text: 'Catalogo integrato: aggiornamento non riuscito.', kind: 'warn' };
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
      setKeyMsg('Chiave non valida: controllala e salvala di nuovo.', 'bad');
    } else {
      catalogNote = { text: 'Aggiornamento non riuscito: uso il catalogo integrato.', kind: 'warn' };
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
      empty.textContent = 'Non assegnata';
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
      setOnbError('Incolla la chiave per continuare.');
      return;
    }
    setOnbError('');
    const submit = $('onb-submit');
    submit.disabled = true;
    submit.textContent = 'Verifico la chiave…';

    settings.apiKey = key;
    await saveSettings();
    const res = await refreshCatalog();

    submit.disabled = false;
    submit.innerHTML = 'Inizia a tradurre <span aria-hidden="true">→</span>';

    if (res.ok) {
      if (normalizeEffort()) await saveSettings();
      showView('settings');
      renderAll();
      return;
    }
    if (res.code === 'AUTH') {
      settings.apiKey = '';
      await saveSettings();
      setOnbError('Chiave non valida: controlla di averla copiata per intero.');
      return;
    }
    // Network hiccup: keep the key and open settings with the built-in catalog.
    catalogNote = { text: 'Catalogo integrato: aggiornamento non riuscito (rete?).', kind: 'warn' };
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
    btn.textContent = ok ? 'Copiato ✓' : 'Copia a mano';
    window.setTimeout(() => { btn.textContent = 'Copia'; }, 1700);
  }

  function toggleVisibility(inputId, buttonId) {
    const input = $(inputId);
    const btn = $(buttonId);
    const show = input.type === 'password';
    input.type = show ? 'text' : 'password';
    btn.textContent = show ? 'Nascondi' : 'Mostra';
    btn.setAttribute('aria-label', show ? 'Nascondi chiave' : 'Mostra chiave');
  }

  /* ---------------------------------------------------------------- settings handlers */

  async function onModelChange() {
    const select = $('model-select');
    settings.model = select.value;
    const entry = catalog.models.find((m) => m.id === settings.model);
    const efforts = entry ? entry.efforts : [];
    if (!efforts.length) settings.effort = '';
    else if (!efforts.includes(settings.effort)) settings.effort = defaultEffort(efforts);
    await saveSettings();
    renderModels();
    renderEffort();
  }

  async function onKeySave() {
    const key = $('key-input').value.trim();
    if (!key) {
      setKeyMsg('Incolla una chiave per continuare.', 'bad');
      return;
    }
    settings.apiKey = key;
    await saveSettings();
    const res = await refreshCatalog();
    if (res.ok && normalizeEffort()) await saveSettings();
    renderAll();
    if (res.ok) {
      setKeyMsg('Chiave verificata. Catalogo aggiornato.', 'ok');
    } else if (res.code === 'AUTH') {
      setKeyMsg('Chiave non valida. Controllala e riprova.', 'bad');
    } else {
      catalogNote = { text: 'Chiave salvata, ma il catalogo non si è aggiornato.', kind: 'warn' };
      renderModels();
      setKeyMsg('Chiave salvata. Il catalogo resta quello integrato.', 'warn');
    }
  }

  function onEditShortcut() {
    try {
      const result = chrome.tabs.create({ url: 'chrome://extensions/shortcuts' });
      if (result && typeof result.catch === 'function') {
        result.catch(() => {
          catalogNote = { text: 'Apri brave://extensions/shortcuts per cambiare la scorciatoia.', kind: 'warn' };
          renderModels();
        });
      }
    } catch (_) {
      catalogNote = { text: 'Apri brave://extensions/shortcuts per cambiare la scorciatoia.', kind: 'warn' };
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

    $('model-select').addEventListener('change', onModelChange);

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
    catalog = (store.catalog && Array.isArray(store.catalog.models) && store.catalog.models.length)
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
