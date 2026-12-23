/* Verso — background service worker.
 * Owns the OpenCode Go API key, talks to the model catalog and streams translations
 * to content scripts over a long-lived port. The page never sees the key.
 */
importScripts('shared.js');

const {
  API_BASE,
  ZEN_BASE,
  CATALOG_VERSION,
  MAX_TEXT,
  LANGUAGES,
  FALLBACK_MODELS,
  DEFAULT_SETTINGS,
  effortLabel,
  resolveEffort,
  modelInfo
} = globalThis.VersoShared;

const SETTINGS_KEY = 'settings';
const CATALOG_KEY = 'catalog';
const CATALOG_TTL_MS = 12 * 60 * 60 * 1000;
const CONTEXT_MENU_ID = 'verso-translate';

class VersoError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}

/* ---------------------------------------------------------------- storage */

async function getSettings() {
  const stored = await chrome.storage.local.get(SETTINGS_KEY);
  return { ...DEFAULT_SETTINGS, ...(stored[SETTINGS_KEY] || {}) };
}

async function saveSettings(patch) {
  const next = { ...(await getSettings()), ...patch };
  await chrome.storage.local.set({ [SETTINGS_KEY]: next });
  return next;
}

async function getCatalog() {
  const stored = await chrome.storage.local.get(CATALOG_KEY);
  const catalog = stored[CATALOG_KEY];
  if (catalog && catalog.version === CATALOG_VERSION && Array.isArray(catalog.models) && catalog.models.length) return catalog;
  return { version: CATALOG_VERSION, models: FALLBACK_MODELS, fetchedAt: 0, source: 'fallback' };
}

/* ---------------------------------------------------------------- errors */

function describeHttpError(status, serverMessage) {
  if (/FreeUsageLimitError|free usage limit/i.test(String(serverMessage || ''))) {
    return new VersoError('FREE_LIMIT', 'Free model limit reached. Pick an OpenCode Go model or try again later.');
  }
  if (status === 401 || status === 403) {
    return new VersoError('AUTH', 'Invalid or unauthorized API key. Check it in Verso settings.');
  }
  if (status === 402) {
    return new VersoError('BILLING', 'OpenCode Go credit exhausted. Check your plan.');
  }
  if (status === 429) {
    return new VersoError('RATE', 'Too many requests or rate limit reached. Try again in a few seconds.');
  }
  if (status === 404) {
    return new VersoError('API', 'Model not available on OpenCode Go. Pick another one in settings.');
  }
  const detail = serverMessage ? ' ' + String(serverMessage).slice(0, 180) : '';
  return new VersoError('API', 'Model error (' + status + ').' + detail);
}

async function readErrorBody(response) {
  try {
    const text = await response.text();
    if (!text) return '';
    try {
      const json = JSON.parse(text);
      return (json && json.error && (json.error.message || json.error.type)) || text;
    } catch (_) {
      return text;
    }
  } catch (_) {
    return '';
  }
}

/* ---------------------------------------------------------------- catalog */

function isFreeEntry(m) {
  const input = m && m.cost && m.cost.text && m.cost.text.input;
  const price = typeof input === 'number' ? input : (input && input.price);
  return price === 0;
}

function baseUrlOf(m, fallback) {
  try {
    const raw = (m && m.api && m.api['chat-completions'] && m.api['chat-completions'].base_url) || fallback;
    const url = new URL(raw);
    if (url.protocol === 'https:' && url.hostname === 'opencode.ai') {
      return (url.origin + url.pathname).replace(/\/+$/, '');
    }
  } catch (_) { /* fall through */ }
  return fallback;
}

function normalizeModel(m, fallbackBaseUrl) {
  const reasoning = (m.capabilities && m.capabilities.reasoning) || {};
  return {
    id: m.id,
    name: m.name || m.id,
    efforts: reasoning.supported && Array.isArray(reasoning.effort) ? reasoning.effort.slice() : [],
    featured: !!(m.go && m.go.featured),
    free: isFreeEntry(m),
    baseUrl: baseUrlOf(m, fallbackBaseUrl)
  };
}

async function fetchCatalogEntries(settings, baseUrl) {
  let response;
  try {
    response = await fetch(baseUrl + '/models', {
      headers: {
        Authorization: 'Bearer ' + settings.apiKey,
        Accept: 'application/json'
      }
    });
  } catch (_) {
    throw new VersoError('NETWORK', 'Connection failed. Check your network and try again.');
  }
  if (!response.ok) {
    throw describeHttpError(response.status, await readErrorBody(response));
  }
  const data = await response.json().catch(() => null);
  return data && Array.isArray(data.data) ? data.data : [];
}

async function fetchCatalog(settings) {
  if (!settings.apiKey) throw new VersoError('NO_KEY', 'Missing API key. Open Verso settings (extension icon) and paste it.');

  // OpenCode Go: every chat-completions model of the plan.
  const goRaw = await fetchCatalogEntries(settings, API_BASE);
  const models = goRaw
    .filter((m) => m && m.id && m.api && m.api['chat-completions'])
    .map((m) => normalizeModel(m, API_BASE));

  // OpenCode Zen free models: chat-completions entries with price 0. Best effort,
  // a failure here must not hide the Go catalog.
  try {
    const zenRaw = await fetchCatalogEntries(settings, ZEN_BASE);
    const seen = new Set(models.map((m) => m.id));
    zenRaw
      .filter((m) => m && m.id && m.api && m.api['chat-completions'] && isFreeEntry(m))
      .forEach((m) => {
        if (seen.has(m.id)) return;
        seen.add(m.id);
        models.push(normalizeModel(m, ZEN_BASE));
      });
  } catch (_) { /* keep the Go models */ }

  if (!models.length) throw new VersoError('CATALOG', 'The model catalog is empty.');
  return { version: CATALOG_VERSION, models, fetchedAt: Date.now(), source: 'live' };
}

async function refreshCatalog({ force = false } = {}) {
  const settings = await getSettings();
  const cached = await getCatalog();
  if (!force && cached.source === 'live' && Date.now() - cached.fetchedAt < CATALOG_TTL_MS) {
    return { ok: true, catalog: cached };
  }
  try {
    const catalog = await fetchCatalog(settings);
    await chrome.storage.local.set({ [CATALOG_KEY]: catalog });
    return { ok: true, catalog };
  } catch (err) {
    return {
      ok: false,
      code: err.code || 'API',
      message: err.message || 'Catalog refresh failed.',
      catalog: cached
    };
  }
}

/* ---------------------------------------------------------------- prompt */

function buildSystemPrompt(lang) {
  return [
    'You are Verso, a translation engine inside a browser extension.',
    'Translate the user\'s text into ' + lang.native + ' (' + lang.code + ').',
    'Rules:',
    '- Output ONLY the translated text: no preamble, notes, explanations or surrounding quotation marks.',
    '- Preserve meaning, tone, register, irony and slang, using the closest natural equivalent in ' + lang.native + '.',
    '- Preserve all formatting: line breaks, paragraphs, emoji, hashtags, @mentions, URLs, code and placeholders exactly as written.',
    '- Leave proper nouns, brand and product names untranslated unless they have a standard ' + lang.native + ' form.',
    '- If the text is already entirely in ' + lang.native + ', return it unchanged.'
  ].join('\n');
}

/* ---------------------------------------------------------------- translate */

function safePost(port, message) {
  try {
    port.postMessage(message);
  } catch (_) {
    /* port already closed by the page */
  }
}

function extractDelta(json) {
  if (!json || typeof json !== 'object') return '';
  if (json.error) {
    throw new VersoError('API', (json.error && json.error.message) || 'Errore dal modello.');
  }
  const choice = Array.isArray(json.choices) ? json.choices[0] : null;
  const delta = choice && choice.delta;
  return delta && typeof delta.content === 'string' ? delta.content : '';
}

async function runTranslation(port, request, signal) {
  const settings = await getSettings();
  if (!settings.apiKey) {
    throw new VersoError('NO_KEY', 'Missing API key. Open Verso settings (extension icon) and paste it.');
  }

  const text = typeof request.text === 'string' ? request.text : '';
  if (!text.trim()) throw new VersoError('EMPTY', 'No text selected.');
  if (text.length > MAX_TEXT) {
    throw new VersoError('TOO_LONG', 'Text too long: the maximum is ' + MAX_TEXT + ' characters.');
  }

  const lang = LANGUAGES.find((l) => l.code === request.targetLang) || LANGUAGES[0];
  const model = request.model || settings.model || DEFAULT_SETTINGS.model;
  const catalog = await getCatalog();
  const info = modelInfo(model, catalog);
  const baseUrl = (info && info.baseUrl) || API_BASE;
  const modelLabel = (info && info.name ? info.name : model) + (info && info.free ? ' · Free' : '');
  const effort = resolveEffort(model, request.effort || settings.effort, catalog);

  const payload = {
    model,
    stream: true,
    messages: [
      { role: 'system', content: buildSystemPrompt(lang) },
      { role: 'user', content: text }
    ]
  };
  if (effort) payload.reasoning_effort = effort;

  const sessionId = settings.sessionId || ('verso-' + Math.random().toString(36).slice(2) + '-' + Date.now());
  if (!settings.sessionId) await saveSettings({ sessionId });

  let response;
  try {
    response = await fetch(baseUrl + '/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer ' + settings.apiKey,
        'x-opencode-session': sessionId
      },
      body: JSON.stringify(payload),
      signal
    });
  } catch (err) {
    if (err && err.name === 'AbortError') return;
    throw new VersoError('NETWORK', 'Connection failed. Check your network and try again.');
  }

  if (!response.ok) {
    throw describeHttpError(response.status, await readErrorBody(response));
  }

  safePost(port, {
    type: 'start',
    modelName: modelLabel,
    effortLabel: effort ? effortLabel(effort) : ''
  });

  const contentType = (response.headers.get('content-type') || '').toLowerCase();
  let full = '';

  if (contentType.includes('text/event-stream') && response.body) {
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    let finished = false;

    while (!finished) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });

      let newline;
      while ((newline = buffer.indexOf('\n')) !== -1) {
        const line = buffer.slice(0, newline).trim();
        buffer = buffer.slice(newline + 1);
        if (!line || !line.startsWith('data:')) continue;
        const data = line.slice(5).trim();
        if (data === '[DONE]') {
          finished = true;
          break;
        }
        let json;
        try {
          json = JSON.parse(data);
        } catch (_) {
          continue;
        }
        const delta = extractDelta(json);
        if (delta) {
          full += delta;
          safePost(port, { type: 'delta', text: delta });
        }
      }
    }
  } else {
    // Some gateways answer with a single JSON body even when stream=true.
    const json = await response.json().catch(() => null);
    if (json && json.error) {
      throw new VersoError('API', (json.error && json.error.message) || 'Errore dal modello.');
    }
    const choice = json && Array.isArray(json.choices) ? json.choices[0] : null;
    const content = choice && choice.message && typeof choice.message.content === 'string' ? choice.message.content : '';
    if (content) {
      full = content;
      safePost(port, { type: 'delta', text: content });
    }
  }

  if (!full.trim()) {
    throw new VersoError('EMPTY_OUTPUT', 'The model returned no text. Try again or pick another model.');
  }

  safePost(port, { type: 'done', text: full, modelName: modelLabel, effortLabel: effort ? effortLabel(effort) : '' });
}

function handleTranslationError(port, err) {
  if (err && err.name === 'AbortError') return;
  if (err instanceof VersoError) {
    safePost(port, { type: 'error', code: err.code, message: err.message });
    return;
  }
  safePost(port, {
    type: 'error',
    code: 'UNKNOWN',
    message: 'Something went wrong. Try again.'
  });
}

chrome.runtime.onConnect.addListener((port) => {
  if (port.name !== 'verso-translate') return;

  const controller = new AbortController();
  let started = false;

  port.onDisconnect.addListener(() => {
    controller.abort();
  });

  port.onMessage.addListener((message) => {
    if (!message || message.type !== 'translate' || started) return;
    started = true;
    runTranslation(port, message, controller.signal).catch((err) => handleTranslationError(port, err));
  });
});

/* ---------------------------------------------------------------- popup messages */

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (!message || typeof message.type !== 'string') return undefined;

  if (message.type === 'get-models') {
    refreshCatalog({ force: false }).then(sendResponse);
    return true;
  }
  if (message.type === 'refresh-models') {
    refreshCatalog({ force: true }).then(sendResponse);
    return true;
  }
  return undefined;
});

/* ---------------------------------------------------------------- triggers */

async function requestTranslationInActiveTab() {
  try {
    const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
    const tab = tabs && tabs[0];
    if (tab && tab.id != null) {
      await chrome.tabs.sendMessage(tab.id, { type: 'verso-translate-selection' });
    }
  } catch (_) {
    /* restricted pages (chrome://, web store, PDF viewer) have no content script */
  }
}

chrome.commands.onCommand.addListener((command) => {
  if (command === 'translate-selection') requestTranslationInActiveTab();
});

chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (info.menuItemId !== CONTEXT_MENU_ID) return;
  if (tab && tab.id != null) {
    chrome.tabs.sendMessage(tab.id, { type: 'verso-translate-selection' }).catch(() => {});
  }
});

async function installContextMenu() {
  try {
    await chrome.contextMenus.removeAll();
    chrome.contextMenus.create({
      id: CONTEXT_MENU_ID,
      title: 'Translate with Verso',
      contexts: ['selection']
    });
  } catch (_) {
    /* ignore */
  }
}

chrome.runtime.onInstalled.addListener(async () => {
  const settings = await getSettings();
  if (!settings.sessionId) await saveSettings({ sessionId: crypto.randomUUID() });
  await installContextMenu();
});

chrome.runtime.onStartup.addListener(() => {
  installContextMenu();
});
