# 04 — API: provider, catalog, prompt, streaming, errors

Owner: the HTTP integration with the translation provider done by `extension/background.js`. Key storage and model selection live in [`02-model.md`](02-model.md).

## Provider (v0.1)

- **OpenAI-compatible Chat Completions only**, on two base URLs of the same host: OpenCode Go `https://opencode.ai/inference/go/openai/v1` (`API_BASE`) and OpenCode Zen `https://opencode.ai/inference/openai/v1` (`ZEN_BASE`, used only for its free models). The only host permission is `https://opencode.ai/*`. Each catalog entry carries its own `baseUrl` and the request goes to that base URL.
- Every request is made by the background service worker; content scripts and the popup never call the network and never see the API key.
- Required headers on translation: `Authorization: Bearer {apiKey}`, `Content-Type: application/json`, `x-opencode-session: {sessionId}`. The session header is mandatory on Go: without it the endpoint answers `MissingSessionID`. Catalog requests send `Authorization` and `Accept: application/json`.
- Requests are aborted through an `AbortController` when the content port disconnects (card closed, page changed). No client-side timeout.

## Catalog

`GET {API_BASE}/models` → keep entries that declare `api["chat-completions"]`; normalize to `{ id, name, efforts, featured }` where `efforts = capabilities.reasoning.supported ? capabilities.reasoning.effort : []` and `featured = !!go.featured`. At v0.1 this yields 21 Go models: DeepSeek V4.1 Flash/Fast/Pro, GLM 5.3/5.3-Flash/5.4/5.3-Fast, Kimi K3/K3.1 Pro/K3.1 Pro Fast/K3.2 Flash, MiMo V2.6 Flash/Pro, MiniMax M3.1 Flash/M4, Step 5, HY4/HY4 flash, Beam Contributor, LongCat 2.5, Iceman Contributor Free (10 of these 21 are paid per-use; `iceman-contributor-free` and `beam-contributor` have price 0 and count as free).

**Free OpenCode Zen models.** A second, best-effort `GET {ZEN_BASE}/models` keeps entries that declare `api["chat-completions"]` and have input price 0; at v0.1 these 8 models are merged after the Go ones by id: `deepseek-v4.1-flash-free`, `mimo-v2.6-flash-free`, `big-pickle`, `iceman-free`, `nemotron-3.5-super-vl-free`, `nemotron-3.5-lightning-free`, `hy4-flash-free`, `flint-v1.1-free`. The result is 29 models, 10 marked `free`. A Zen request failure is ignored and leaves the Go catalog intact. Models on other APIs stay out in v0.1: GPT-6 Luna and other Responses-only models, responses-only free models (`subq-savant-1.4-free`, `muse-ember-1.1-free`), Claude and other Messages models.

## Translation request

`POST {model.baseUrl}/chat/completions` — Go models use `API_BASE`, free Zen models use `ZEN_BASE`; both accept the same OpenCode key and the same headers.

```json
{
  "model": "deepseek-v4.1-flash",
  "stream": true,
  "messages": [
    { "role": "system", "content": "…prompt…" },
    { "role": "user", "content": "<selected text>" }
  ],
  "reasoning_effort": "low"
}
```

`reasoning_effort` is included only when `resolveEffort` returns a non-empty value (see [`02-model.md`](02-model.md)).

**System prompt (built from the chosen language `{native} ({code})`):** the model is told it is Verso, a translation engine inside a browser extension, and to follow six rules: (1) output only the translated text — no preamble, notes or surrounding quotes; (2) preserve meaning, tone, register, irony and slang with the closest natural equivalent; (3) preserve all formatting — line breaks, paragraphs, emoji, hashtags, @mentions, URLs, code, placeholders — exactly as written; (4) leave proper nouns, brands and product names untranslated unless a standard form exists; (5) if the text is already entirely in the target language, return it unchanged. The user message is the raw selected text, nothing else.

## Streaming and response parsing

- The response is read as an SSE stream. Lines beginning with `data:` are parsed as JSON; `choices[0].delta.content` fragments are accumulated and forwarded to the content script as `{type:'delta', text}`; `delta.reasoning_content` is ignored.
- `data: [DONE]` ends the stream. A JSON object with `error` aborts with a `VersoError('API', message)`.
- If the response content type is not `text/event-stream`, the body is parsed as a single `chat.completion` and `choices[0].message.content` is sent as one delta.
- Before deltas, the background emits `{type:'start', modelName, effortLabel}` so the card can show `{Model name} · {Effort label}`. Completion emits `{type:'done', text, modelName, effortLabel}`; failures emit `{type:'error', code, message}`.
- If no text was produced, the error code is `EMPTY_OUTPUT`.

## Errors

Background `VersoError` codes sent to the card: `NO_KEY`, `EMPTY`, `TOO_LONG`, `AUTH`, `BILLING`, `RATE`, `FREE_LIMIT`, `API`, `NETWORK`, `EMPTY_OUTPUT`, `CATALOG`; unexpected exceptions become `UNKNOWN`. Content-side codes `Connection interrupted` / `Extension unavailable` cover port disconnect or a failed `connect` (error titles in [`01-usage.md`](01-usage.md)).

| Condition | Code | User-facing message (from background) | Retry allowed |
|---|---|---|---|
| No `apiKey` stored | `NO_KEY` | Missing API key. Open Verso settings (extension icon) and paste it. | no |
| HTTP 401 / 403 | `AUTH` | Invalid or unauthorized API key. Check it in Verso settings. | yes |
| HTTP 402 | `BILLING` | OpenCode Go credit exhausted. Check your plan. | yes |
| HTTP 429 | `RATE` | Too many requests or rate limit reached. Try again in a few seconds. | yes |
| Free Zen model limit reached (`FreeUsageLimitError` in the error body) | `FREE_LIMIT` | Free model limit reached. Pick an OpenCode Go model or try again later. | yes |
| HTTP 404 | `API` | Model not available on OpenCode Go. Pick another one in settings. | yes |
| Other HTTP error | `API` | Model error ({status}). {detail, max 180 chars} | yes |
| Fetch failure | `NETWORK` | Connection failed. Check your network and try again. | yes |
| Text over 8,000 chars | `TOO_LONG` | Text too long: the maximum is 8000 characters. | no |
| Empty selection | `EMPTY` | No text selected. | no |
| Empty model output | `EMPTY_OUTPUT` | The model returned no text. Try again or pick another model. | yes |

Catalog refresh failures reuse the same code mapping (AUTH marks the key invalid); the popup reports them as catalog notes instead of card errors.

## Planned providers (not in v0.1)

Recorded requirement (23 Dec 2026): Verso must be compatible with **OpenAI** and **Anthropic Claude** as well. These are pending increments in the [specs index](../specs/README.md), with no design decided yet beyond being direct providers alongside OpenCode Go:

- **0002 — OpenAI provider:** add a direct OpenAI provider (its own API key, model/effort selection, models currently reachable only through the Responses API such as GPT-6 Luna). The per-model `baseUrl` and the shared catalog/request code in `background.js` are the starting point; details are decided in that spec.
- **0003 — Claude provider:** add a direct Anthropic Claude provider (Messages API), with the same provider-selection surface.

Until those specs start, v0.1 remains OpenCode Go chat-completions only.
