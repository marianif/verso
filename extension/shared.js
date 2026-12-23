/* Verso — shared constants and helpers.
 * Classic script: loaded by the service worker (importScripts), content scripts and the popup.
 * Everything hangs off globalThis.VersoShared.
 */
(() => {
  'use strict';

  /** OpenCode Go: paid-plan catalog and its OpenAI-compatible endpoint. */
  const API_BASE = 'https://opencode.ai/inference/go/openai/v1';
  /** OpenCode Zen: used only for its free chat-completions models. */
  const ZEN_BASE = 'https://opencode.ai/inference/openai/v1';
  /** Bump when the catalog entry shape or its sources change, so stale caches refresh. */
  const CATALOG_VERSION = 2;
  const MAX_TEXT = 8000;

  /** Target languages offered by the extension (native name + English label). */
  const LANGUAGES = [
    { code: 'en', native: 'English', label: 'English' },
    { code: 'it', native: 'Italiano', label: 'Italian' },
    { code: 'es', native: 'Español', label: 'Spanish' },
    { code: 'fr', native: 'Français', label: 'French' },
    { code: 'de', native: 'Deutsch', label: 'German' },
    { code: 'pt', native: 'Português', label: 'Portuguese' },
    { code: 'nl', native: 'Nederlands', label: 'Dutch' },
    { code: 'ja', native: '日本語', label: 'Japanese' },
    { code: 'ko', native: '한국어', label: 'Korean' },
    { code: 'zh', native: '中文（简体）', label: 'Chinese (Simplified)' },
    { code: 'ar', native: 'العربية', label: 'Arabic' },
    { code: 'ru', native: 'Русский', label: 'Russian' },
    { code: 'tr', native: 'Türkçe', label: 'Turkish' },
    { code: 'pl', native: 'Polski', label: 'Polish' },
    { code: 'sv', native: 'Svenska', label: 'Swedish' },
    { code: 'da', native: 'Dansk', label: 'Danish' },
    { code: 'no', native: 'Norsk', label: 'Norwegian' },
    { code: 'fi', native: 'Suomi', label: 'Finnish' },
    { code: 'el', native: 'Ελληνικά', label: 'Greek' },
    { code: 'he', native: 'עברית', label: 'Hebrew' },
    { code: 'hi', native: 'हिन्दी', label: 'Hindi' },
    { code: 'id', native: 'Bahasa Indonesia', label: 'Indonesian' },
    { code: 'cs', native: 'Čeština', label: 'Czech' },
    { code: 'ro', native: 'Română', label: 'Romanian' },
    { code: 'uk', native: 'Українська', label: 'Ukrainian' }
  ];

  /** Short labels for reasoning effort values. */
  const EFFORT_LABELS = {
    none: 'Off',
    minimal: 'Minimal',
    low: 'Fast',
    medium: 'Balanced',
    high: 'Precise',
    xhigh: 'Thorough',
    max: 'Max'
  };

  const EFFORT_HINTS = {
    none: 'No reasoning: immediate answer.',
    minimal: 'Barely any reasoning.',
    low: 'Quick answer, ideal for short sentences.',
    medium: 'Balanced between speed and care.',
    high: 'More careful, for long or delicate text.',
    xhigh: 'In-depth reasoning.',
    max: 'Top quality, a little slower.'
  };

  /**
   * Built-in snapshot of the catalog, used until a live refresh succeeds:
   * 21 OpenCode Go chat-completions models (2 of them free) + 8 free OpenCode Zen
   * chat-completions models. Each entry carries its own chat-completions baseUrl.
   */
  const FALLBACK_MODELS = [
    { id: 'deepseek-v4.1-flash', name: 'DeepSeek V4.1 Flash 1214', efforts: ['low', 'high', 'max'], featured: true, free: false, baseUrl: 'https://opencode.ai/inference/go/openai/v1' },
    { id: 'deepseek-v4-pro', name: 'DeepSeek V4 Pro', efforts: ['high', 'max'], featured: false, free: false, baseUrl: 'https://opencode.ai/inference/go/openai/v1' },
    { id: 'glm-5.3', name: 'GLM-5.3', efforts: ['low', 'high', 'max'], featured: true, free: false, baseUrl: 'https://opencode.ai/inference/go/openai/v1' },
    { id: 'glm-5.3-flash', name: 'GLM-5.3-Flash', efforts: ['low', 'high', 'max'], featured: false, free: false, baseUrl: 'https://opencode.ai/inference/go/openai/v1' },
    { id: 'kimi-k3', name: 'Kimi K3', efforts: ['max'], featured: false, free: false, baseUrl: 'https://opencode.ai/inference/go/openai/v1' },
    { id: 'mimo-v2.6-flash', name: 'MiMo-V2.6-Flash', efforts: [], featured: false, free: false, baseUrl: 'https://opencode.ai/inference/go/openai/v1' },
    { id: 'mimo-v2.6-pro', name: 'MiMo-V2.6-Pro', efforts: [], featured: false, free: false, baseUrl: 'https://opencode.ai/inference/go/openai/v1' },
    { id: 'minimax-m3.1-flash', name: 'MiniMax M3.1 Flash', efforts: ['low', 'medium', 'high', 'xhigh', 'max'], featured: false, free: false, baseUrl: 'https://opencode.ai/inference/go/openai/v1' },
    { id: 'kimi-k3.1-pro', name: 'Kimi K3.1 Pro', efforts: ['low', 'high', 'max'], featured: true, free: false, baseUrl: 'https://opencode.ai/inference/go/openai/v1' },
    { id: 'iceman-contributor-free', name: 'Iceman Contributor Free', efforts: [], featured: false, free: true, baseUrl: 'https://opencode.ai/inference/go/openai/v1' },
    { id: 'hy4', name: 'Hy4', efforts: ['none', 'high'], featured: false, free: false, baseUrl: 'https://opencode.ai/inference/go/openai/v1' },
    { id: 'longcat-2.5', name: 'LongCat-2.5', efforts: [], featured: false, free: false, baseUrl: 'https://opencode.ai/inference/go/openai/v1' },
    { id: 'step-5', name: 'Step 5', efforts: ['low', 'medium', 'high', 'xhigh', 'max'], featured: true, free: false, baseUrl: 'https://opencode.ai/inference/go/openai/v1' },
    { id: 'hy4-flash', name: 'Hy4 flash', efforts: ['none', 'high'], featured: true, free: false, baseUrl: 'https://opencode.ai/inference/go/openai/v1' },
    { id: 'beam-contributor', name: 'Beam Contributor', efforts: ['low', 'medium', 'high', 'xhigh', 'max'], featured: false, free: true, baseUrl: 'https://opencode.ai/inference/go/openai/v1' },
    { id: 'glm-5.4', name: 'GLM-5.4', efforts: ['low', 'high', 'max'], featured: false, free: false, baseUrl: 'https://opencode.ai/inference/go/openai/v1' },
    { id: 'minimax-m4', name: 'MiniMax M4', efforts: ['low', 'medium', 'high', 'xhigh', 'max'], featured: false, free: false, baseUrl: 'https://opencode.ai/inference/go/openai/v1' },
    { id: 'deepseek-v4.1-flash-fast', name: 'DeepSeek V4.1 Flash 1214 Fast', efforts: ['low', 'high', 'max'], featured: false, free: false, baseUrl: 'https://opencode.ai/inference/go/openai/v1' },
    { id: 'glm-5.3-fast', name: 'GLM-5.3 Fast', efforts: ['low', 'high', 'max'], featured: false, free: false, baseUrl: 'https://opencode.ai/inference/go/openai/v1' },
    { id: 'kimi-k3.1-pro-fast', name: 'Kimi K3.1 Pro Fast', efforts: ['low', 'high', 'max'], featured: false, free: false, baseUrl: 'https://opencode.ai/inference/go/openai/v1' },
    { id: 'kimi-k3.2-flash', name: 'Kimi K3.2 Flash', efforts: ['low', 'high', 'max'], featured: true, free: false, baseUrl: 'https://opencode.ai/inference/go/openai/v1' },
    { id: 'deepseek-v4.1-flash-free', name: 'DeepSeek V4.1 Flash 1214 Free', efforts: ['low', 'high', 'max'], featured: false, free: true, baseUrl: 'https://opencode.ai/inference/openai/v1' },
    { id: 'mimo-v2.6-flash-free', name: 'MiMo-V2.6-Flash Free', efforts: [], featured: false, free: true, baseUrl: 'https://opencode.ai/inference/openai/v1' },
    { id: 'big-pickle', name: 'Big Pickle', efforts: [], featured: false, free: true, baseUrl: 'https://opencode.ai/inference/openai/v1' },
    { id: 'iceman-free', name: 'Iceman Free', efforts: [], featured: false, free: true, baseUrl: 'https://opencode.ai/inference/openai/v1' },
    { id: 'nemotron-3.5-super-vl-free', name: 'Nemotron 3.5 Super VL Free', efforts: ['none', 'minimal', 'low', 'medium', 'high', 'xhigh'], featured: false, free: true, baseUrl: 'https://opencode.ai/inference/openai/v1' },
    { id: 'nemotron-3.5-lightning-free', name: 'Nemotron 3.5 Lightning Free', efforts: [], featured: false, free: true, baseUrl: 'https://opencode.ai/inference/openai/v1' },
    { id: 'hy4-flash-free', name: 'Hy4 flash Free', efforts: ['none', 'high'], featured: false, free: true, baseUrl: 'https://opencode.ai/inference/openai/v1' },
    { id: 'flint-v1.1-free', name: 'Flint 1.1 Free', efforts: [], featured: false, free: true, baseUrl: 'https://opencode.ai/inference/openai/v1' }
  ];

  const DEFAULT_SETTINGS = {
    apiKey: '',
    model: 'deepseek-v4.1-flash',
    effort: 'low',
    targetLang: 'en',
    pillEnabled: true,
    sessionId: ''
  };

  function languageByCode(code) {
    return LANGUAGES.find((l) => l.code === code) || LANGUAGES[0];
  }

  function effortLabel(effort) {
    return EFFORT_LABELS[effort] || effort || '';
  }

  /** Catalog entry for a model id, or null when it is not in the catalog. */
  function modelInfo(modelId, catalog) {
    const list = (catalog && catalog.models) || FALLBACK_MODELS;
    return list.find((m) => m.id === modelId) || null;
  }

  function modelName(modelId, catalog) {
    const entry = modelInfo(modelId, catalog);
    return entry ? entry.name : modelId;
  }

  /** Pick the effort to use for a model: keep the requested one if supported, otherwise a sensible default. */
  function resolveEffort(modelId, effort, catalog) {
    const entry = modelInfo(modelId, catalog);
    const efforts = (entry && entry.efforts) || [];
    if (!efforts.length) return '';
    if (efforts.includes(effort)) return effort;
    if (efforts.includes('low')) return 'low';
    if (efforts.includes('medium')) return 'medium';
    if (efforts.includes('high')) return 'high';
    return efforts[0];
  }

  globalThis.VersoShared = {
    API_BASE,
    ZEN_BASE,
    CATALOG_VERSION,
    MAX_TEXT,
    LANGUAGES,
    EFFORT_LABELS,
    EFFORT_HINTS,
    FALLBACK_MODELS,
    DEFAULT_SETTINGS,
    languageByCode,
    effortLabel,
    modelInfo,
    modelName,
    resolveEffort
  };
})();
