/* Verso — shared constants and helpers.
 * Classic script: loaded by the service worker (importScripts), content scripts and the popup.
 * Everything hangs off globalThis.VersoShared.
 */
(() => {
  'use strict';

  const API_BASE = 'https://opencode.ai/inference/go/openai/v1';
  const MAX_TEXT = 8000;

  /** Target languages offered by the extension (native name + Italian label). */
  const LANGUAGES = [
    { code: 'en', native: 'English', it: 'Inglese' },
    { code: 'it', native: 'Italiano', it: 'Italiano' },
    { code: 'es', native: 'Español', it: 'Spagnolo' },
    { code: 'fr', native: 'Français', it: 'Francese' },
    { code: 'de', native: 'Deutsch', it: 'Tedesco' },
    { code: 'pt', native: 'Português', it: 'Portoghese' },
    { code: 'nl', native: 'Nederlands', it: 'Olandese' },
    { code: 'ja', native: '日本語', it: 'Giapponese' },
    { code: 'ko', native: '한국어', it: 'Coreano' },
    { code: 'zh', native: '中文（简体）', it: 'Cinese semplificato' },
    { code: 'ar', native: 'العربية', it: 'Arabo' },
    { code: 'ru', native: 'Русский', it: 'Russo' },
    { code: 'tr', native: 'Türkçe', it: 'Turco' },
    { code: 'pl', native: 'Polski', it: 'Polacco' },
    { code: 'sv', native: 'Svenska', it: 'Svedese' },
    { code: 'da', native: 'Dansk', it: 'Danese' },
    { code: 'no', native: 'Norsk', it: 'Norvegese' },
    { code: 'fi', native: 'Suomi', it: 'Finlandese' },
    { code: 'el', native: 'Ελληνικά', it: 'Greco' },
    { code: 'he', native: 'עברית', it: 'Ebraico' },
    { code: 'hi', native: 'हिन्दी', it: 'Hindi' },
    { code: 'id', native: 'Bahasa Indonesia', it: 'Indonesiano' },
    { code: 'cs', native: 'Čeština', it: 'Ceco' },
    { code: 'ro', native: 'Română', it: 'Rumeno' },
    { code: 'uk', native: 'Українська', it: 'Ucraino' }
  ];

  /** Short Italian labels for reasoning effort values. */
  const EFFORT_LABELS = {
    none: 'Off',
    minimal: 'Minimo',
    low: 'Veloce',
    medium: 'Equilibrato',
    high: 'Preciso',
    xhigh: 'Molto',
    max: 'Massimo'
  };

  const EFFORT_HINTS = {
    none: 'Nessun ragionamento: risposta immediata.',
    minimal: 'Quasi nessun ragionamento.',
    low: 'Risposta rapida, ideale per frasi brevi.',
    medium: 'Equilibrato tra velocità e cura.',
    high: 'Più curato, per testi lunghi o delicati.',
    xhigh: 'Ragionamento approfondito.',
    max: 'Massima qualità, un po’ più lento.'
  };

  /** Built-in snapshot of the OpenCode Go catalog (chat-completions models only), used until a live refresh succeeds. */
  const FALLBACK_MODELS = [
    { id: 'deepseek-v4.1-flash', name: 'DeepSeek V4.1 Flash 1214', efforts: ['low', 'high', 'max'], featured: true },
    { id: 'deepseek-v4-pro', name: 'DeepSeek V4 Pro', efforts: ['high', 'max'], featured: false },
    { id: 'glm-5.3', name: 'GLM-5.3', efforts: ['low', 'high', 'max'], featured: true },
    { id: 'glm-5.3-flash', name: 'GLM-5.3-Flash', efforts: ['low', 'high', 'max'], featured: false },
    { id: 'kimi-k3', name: 'Kimi K3', efforts: ['max'], featured: false },
    { id: 'mimo-v2.6-flash', name: 'MiMo-V2.6-Flash', efforts: [], featured: false },
    { id: 'mimo-v2.6-pro', name: 'MiMo-V2.6-Pro', efforts: [], featured: false },
    { id: 'minimax-m3.1-flash', name: 'MiniMax M3.1 Flash', efforts: ['low', 'medium', 'high', 'xhigh', 'max'], featured: false },
    { id: 'kimi-k3.1-pro', name: 'Kimi K3.1 Pro', efforts: ['low', 'high', 'max'], featured: true },
    { id: 'iceman-contributor-free', name: 'Iceman Contributor Free', efforts: [], featured: false },
    { id: 'hy4', name: 'Hy4', efforts: ['none', 'high'], featured: false },
    { id: 'longcat-2.5', name: 'LongCat-2.5', efforts: [], featured: false },
    { id: 'step-5', name: 'Step 5', efforts: ['low', 'medium', 'high', 'xhigh', 'max'], featured: true },
    { id: 'hy4-flash', name: 'Hy4 flash', efforts: ['none', 'high'], featured: true },
    { id: 'beam-contributor', name: 'Beam Contributor', efforts: ['low', 'medium', 'high', 'xhigh', 'max'], featured: false },
    { id: 'glm-5.4', name: 'GLM-5.4', efforts: ['low', 'high', 'max'], featured: false },
    { id: 'minimax-m4', name: 'MiniMax M4', efforts: ['low', 'medium', 'high', 'xhigh', 'max'], featured: false },
    { id: 'deepseek-v4.1-flash-fast', name: 'DeepSeek V4.1 Flash 1214 Fast', efforts: ['low', 'high', 'max'], featured: false },
    { id: 'glm-5.3-fast', name: 'GLM-5.3 Fast', efforts: ['low', 'high', 'max'], featured: false },
    { id: 'kimi-k3.1-pro-fast', name: 'Kimi K3.1 Pro Fast', efforts: ['low', 'high', 'max'], featured: false },
    { id: 'kimi-k3.2-flash', name: 'Kimi K3.2 Flash', efforts: ['low', 'high', 'max'], featured: true }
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

  /** Pick the effort to use for a model: keep the requested one if supported, otherwise a sensible default. */
  function resolveEffort(modelId, effort, catalog) {
    const list = (catalog && catalog.models) || FALLBACK_MODELS;
    const entry = list.find((m) => m.id === modelId);
    const efforts = (entry && entry.efforts) || [];
    if (!efforts.length) return '';
    if (efforts.includes(effort)) return effort;
    if (efforts.includes('low')) return 'low';
    if (efforts.includes('medium')) return 'medium';
    if (efforts.includes('high')) return 'high';
    return efforts[0];
  }

  function modelName(modelId, catalog) {
    const list = (catalog && catalog.models) || FALLBACK_MODELS;
    const entry = list.find((m) => m.id === modelId);
    return entry ? entry.name : modelId;
  }

  globalThis.VersoShared = {
    API_BASE,
    MAX_TEXT,
    LANGUAGES,
    EFFORT_LABELS,
    EFFORT_HINTS,
    FALLBACK_MODELS,
    DEFAULT_SETTINGS,
    languageByCode,
    effortLabel,
    resolveEffort,
    modelName
  };
})();
