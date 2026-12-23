# 04 — API: provider, catalog, prompt, streaming, errors

Owner: the HTTP integration with the translation provider done by `extension/background.js`. Key storage and model selection live in [`02-model.md`](02-model.md).

## Provider (v0.1)

- **OpenCode Go only**, OpenAI-compatible Chat Completions API: base URL `https://opencode.ai/inference/go/openai/v1`; the only host permission is `https://opencode.ai/*`.
- Every request is made by the background service worker; content scripts and the popup never call the network and never see the API key.
- Required headers on translation: `Authorization: Bearer {apiKey}`, `Content-Type: application/json`, `x-opencode-session: {sessionId}`. The session header is mandatory on Go: without it the endpoint answers `MissingSessionID`. Catalog requests send `Authorization` and `Accept: application/json`.
- Requests are aborted through an `AbortController` when the content port disconnects (card closed, page changed). No client-side timeout.

## Catalog

`GET {API_BASE}/models` → keep entries that declare `api["chat-completions"]`; normalize to `{ id, name, efforts, featured }` where `efforts = capabilities.reasoning.supported ? capabilities.reasoning.effort : []` and `featured = !!go.featured`. At v0.1 this yields 21 of 41 catalog entries (DeepSeek V4.1 Flash/Fast/Pro, GLM 5.3/5.3-Flash/5.4/5.3-Fast, Kimi K3/K3.1 Pro/K3.1 Pro Fast/K3.2 Flash, MiMo V2.6 Flash/Pro, MiniMax M3.1 Flash/M4, Step 5, HY4/HY4 flash, Beam Contributor, LongCat 2.5, Iceman Contributor Free). GPT-6 Luna (Responses API) and Claude models (Messages API) are filtered out in v0.1.

## Translation request

`POST {API_BASE}/chat/completions`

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

Background `VersoError` codes sent to the card: `NO_KEY`, `EMPTY`, `TOO_LONG`, `AUTH`, `BILLING`, `RATE`, `API`, `NETWORK`, `EMPTY_OUTPUT`, `CATALOG`; unexpected exceptions become `UNKNOWN`. Content-side codes `Connessione interrotta` / `Estensione non disponibile` cover port disconnect or a failed `connect` (error titles in [`01-usage.md`](01-usage.md)).

| Condition | Code | User-facing message (from background) | Retry allowed |
|---|---|---|---|
| No `apiKey` stored | `NO_KEY` | Manca la chiave API. Apri le impostazioni di Verso (icona dell’estensione) e incollala. | no |
| HTTP 401 / 403 | `AUTH` | Chiave API non valida o non autorizzata. Controllala dalle impostazioni di Verso. | yes |
| HTTP 402 | `BILLING` | Credito OpenCode Go esaurito. Controlla il tuo piano. | yes |
| HTTP 429 | `RATE` | Troppe richieste o limite raggiunto. Riprova tra qualche secondo. | yes |
| HTTP 404 | `API` | Modello non disponibile su OpenCode Go. Scegline un altro nelle impostazioni. | yes |
| Other HTTP error | `API` | Errore del modello ({status}). {detail, max 180 chars} | yes |
| Fetch failure | `NETWORK` | Connessione non riuscita. Controlla la rete e riprova. | yes |
| Text over 8,000 chars | `TOO_LONG` | Testo troppo lungo: il massimo è 8000 caratteri. | no |
| Empty selection | `EMPTY` | Nessun testo selezionato. | no |
| Empty model output | `EMPTY_OUTPUT` | Il modello non ha restituito testo. Riprova o scegli un altro modello. | yes |

Catalog refresh failures reuse the same code mapping (AUTH marks the key invalid); the popup reports them as catalog notes instead of card errors.

## Planned providers (not in v0.1)

Recorded requirement (23 Dec 2026): Verso must be compatible with **OpenAI** and **Anthropic Claude** as well. These are pending increments in the [specs index](../specs/README.md), with no design decided yet beyond being direct providers alongside OpenCode Go:

- **0002 — OpenAI provider:** add a direct OpenAI provider (its own API key, model/effort selection, models currently reachable only through the Responses API such as GPT-6 Luna). Provider boundary to be introduced in `background.js`; details are decided in that spec.
- **0003 — Claude provider:** add a direct Anthropic Claude provider (Messages API), with the same provider-selection surface.

Until those specs start, v0.1 remains OpenCode Go chat-completions only.
