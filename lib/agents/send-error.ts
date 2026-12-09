export type SendFailure = { code: string; title: string; detail: string; settings: boolean };

/** Turn a failed send into a card. Never surface raw provider or database JSON. */
export function explainSendFailure(status: number, body: { error?: string; code?: string; title?: string; detail?: string } = {}): SendFailure {
  if (body.title) {
    return { code: body.code || "error", title: body.title, detail: body.detail || "Retry, or open Settings if a key is missing.", settings: body.code !== "network" };
  }
  const raw = body.error || "";
  const missingKey = raw.match(/No API key set for ([^—-]+)/i);
  if (missingKey) {
    const provider = missingKey[1].trim();
    return { code: "no_key", title: "No API key is set", detail: `No API key set for ${provider} — open Settings`, settings: true };
  }
  const attempts = raw.match(/^KibotAI tried these providers:\s*(.+)$/i);
  if (attempts) {
    return { code: "providers_exhausted", title: "All fallback providers failed", detail: attempts[1], settings: true };
  }
  if (/gemini|google/i.test(raw) && /reject|401|403|invalid|not valid|api key|did not accept/i.test(raw)) {
    return { code: "invalid_key", title: "Gemini rejected the key", detail: "Replace the Google Gemini key in Settings > API keys, then retry.", settings: true };
  }
  if (/\b401\b|\b403\b|unauthori[sz]ed|authentication failed|invalid (?:api )?key|key (?:was )?rejected/i.test(raw)) {
    return { code: "provider_key", title: "A provider rejected its key", detail: "KibotAI tried fallback models, but a provider rejected its key. Check the connected keys in Settings > API keys.", settings: true };
  }
  if (body.code === "no_model" || /no (working )?model|needs a chat model|add a provider key|no api key/i.test(raw)) {
    return { code: "no_model", title: "No working model key", detail: "No API key set — open Settings", settings: true };
  }
  if (status === 429 || /\b429\b|rate limit|rate_limit|slow down|too many requests/i.test(raw)) {
    return { code: "rate_limit", title: "The provider asked us to slow down", detail: "Wait a moment, then retry.", settings: false };
  }
  if (/network|could not reach|failed to fetch|fetch failed|ECONN|ENOTFOUND|ETIMEDOUT/i.test(raw)) {
    return { code: "network", title: "Could not reach the provider", detail: "Check the connection, then retry.", settings: false };
  }
  if (/column .+ does not exist/i.test(raw)) {
    return { code: "server", title: "The message could not be saved", detail: "Restart KibotAI so it can update the local database, then retry.", settings: false };
  }
  if (/unknown argument|prisma|invocation/i.test(raw)) {
    return { code: "server", title: "The message could not be saved", detail: "Retry. Nothing was sent to another person.", settings: false };
  }
  return { code: body.code || "providers_exhausted", title: "No connected model could answer", detail: "KibotAI tried the available fallback models. Check provider keys and model access, then retry.", settings: true };
}
