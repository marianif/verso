# 02 — Model: settings, storage, effort and languages

Owner: data shapes, defaults, validation and the rules that resolve model choices. Shared constants live in [`../extension/shared.js`](../extension/shared.js).

## Settings object

Stored by the popup and background under `chrome.storage.local` key `settings` (single object, merged over `DEFAULT_SETTINGS` on every read).

| Field | Type | Default | Meaning |
|---|---|---|---|
| `apiKey` | string | `""` | OpenCode Go API key, pasted in the onboarding or key section |
| `model` | string | `deepseek-v4.1-flash` | Catalog model id used for translations |
| `effort` | string | `low` | Requested reasoning effort; `""` when the model exposes none |
| `targetLang` | string | `en` | Default target language code from `LANGUAGES` |
| `pillEnabled` | boolean | `true` | Show the selection pill on pages |
| `sessionId` | string | `""` → UUID | Stable per-install id sent as `x-opencode-session`; generated at install if missing |

- Content scripts receive a copy of the settings object through `chrome.storage.local.get` and `storage.onChanged`, but only read `pillEnabled` and `targetLang`; the API key is never read there.
- The background reads settings fresh for every translation and catalog refresh, so popup changes apply immediately.

## Catalog cache

Stored under `chrome.storage.local` key `catalog`:

```json
{
  "version": 2,
  "models": [{ "id": "deepseek-v4.1-flash", "name": "DeepSeek V4.1 Flash 1214", "efforts": ["low", "high", "max"], "featured": true, "free": false, "baseUrl": "https://opencode.ai/inference/go/openai/v1" }],
  "fetchedAt": 1798036952000,
  "source": "live"
}
```

- Each model entry carries `id`, `name`, `efforts`, `featured`, `free` (true when the provider price is 0) and `baseUrl` (the model's chat-completions base URL, always on `https://opencode.ai`).
- Sources merged by id, Go first: the OpenCode Go catalog (`API_BASE`: 21 chat-completions models, 2 free — `iceman-contributor-free`, `beam-contributor`) and the free chat-completions models of OpenCode Zen (`ZEN_BASE`: 8 free — `deepseek-v4.1-flash-free`, `mimo-v2.6-flash-free`, `big-pickle`, `iceman-free`, `nemotron-3.5-super-vl-free`, `nemotron-3.5-lightning-free`, `hy4-flash-free`, `flint-v1.1-free`). 29 models, 10 free.
- `version` equals `CATALOG_VERSION` (2). A cached catalog with another version is ignored: the background falls back to `FALLBACK_MODELS` and the popup refreshes live.
- `source` is `live` after a successful refresh or `fallback` when no valid cache exists.
- TTL: 12 hours (`CATALOG_TTL_MS`); the popup refreshes when the cached live catalog is older, and the refresh button always forces a fetch.
- Fallback: `FALLBACK_MODELS` in `shared.js`, a snapshot of the same 29 models with the same fields, used before the first refresh or when the network fails.
- Refresh failure keeps the existing catalog; error codes `AUTH` flag the saved key as invalid in the popup. A Zen failure never hides the Go catalog.

## Effort resolution

- A model with an empty `efforts` array never receives `reasoning_effort` (the row is hidden in the popup and the background resolves `""`).
- `resolveEffort(modelId, effort, catalog)`: keep the requested effort if the model supports it; otherwise take `low`, then `medium`, then `high`, then the first listed effort. An unknown model id behaves as no efforts.
- In the popup, changing model sets the effort to the first available of `low`, `medium`, `high`, else the first effort, else `""`. Changing effort writes the chosen value.
- Effort values are provider strings (`none`, `minimal`, `low`, `medium`, `high`, `xhigh`, `max`); display labels and hints are in `EFFORT_LABELS` / `EFFORT_HINTS`.

| Effort | Label | Hint |
|---|---|---|
| `none` | Off | No reasoning: immediate answer. |
| `minimal` | Minimal | Barely any reasoning. |
| `low` | Fast | Quick answer, ideal for short sentences. |
| `medium` | Balanced | Balanced between speed and care. |
| `high` | Precise | More careful, for long or delicate text. |
| `xhigh` | Thorough | In-depth reasoning. |
| `max` | Max | Top quality, a little slower. |

## Languages

`LANGUAGES` lists 25 targets as `{ code, native, label }`: en, it, es, fr, de, pt, nl, ja, ko, zh, ar, ru, tr, pl, sv, da, no, fi, el, he, hi, id, cs, ro, uk. Code `en` (English) is the default. The popup option text is `{label} · {native}` unless both coincide; the card and its menu show native names only. `languageByCode` falls back to the first language on unknown codes.

## Other shared limits

- `MAX_TEXT = 8000` characters per translation, enforced in the background and reflected in the card error.
- `API_BASE = https://opencode.ai/inference/go/openai/v1`.
- UI constants for the selection overlay (pill/card) are re-declared inside the content script's closed shadow root; there is no runtime theme switching and no dark mode.
