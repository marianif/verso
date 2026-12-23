# 0001 — Call the provider API directly from the service worker (BYOK)

Status: accepted — 23 Dec 2026 (v0.1, spec 0001)

## Context

Verso must use the user's own OpenCode Go account with no server of ours, keep the key out of
web pages, and stay usable as an unpacked extension without a local daemon. Requests need custom
headers (`Authorization`, `x-opencode-session`) and streaming responses.

## Decision

The background service worker calls `https://opencode.ai/inference/go/openai/v1` directly with
`fetch`, using an API key stored in `chrome.storage.local` and pasted by the user in the popup.
The content script talks only to the service worker through the `verso-translate` port; the popup
talks to it through `runtime.sendMessage`. The extension holds a single host permission for the
provider origin and no backend.

## Consequences

- No server to run or pay for; the key never enters page DOM and content scripts never read it.
- Adding providers (pending OpenAI 0002, Claude 0003) means adding provider adapters inside the
  service worker and provider selection in settings, not changing the page overlay.
- Store review needs a test API key because functionality depends on the user's paid-plan credential;
  the listing cannot be verified by a reviewer without credentials.
- A future non-OpenAI-compatible provider (Anthropic Messages) cannot reuse the OpenAI-compatible
  request path as-is; the provider boundary must be introduced when that spec starts.
