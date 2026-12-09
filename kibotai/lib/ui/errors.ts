export type ErrorCode =
  | "not_found"
  | "server"
  | "offline"
  | "rate_limit"
  | "invalid_key"
  | "provider_down"
  | "permission_denied"
  | "no_key";

export type ErrorCopy = {
  code: ErrorCode;
  title: string;
  body: string;
  action: string;
  /** Stable line written to the console so a report can be matched to a screen. */
  log: string;
};

export const ERRORS: Record<ErrorCode, ErrorCopy> = {
  not_found: {
    code: "not_found",
    title: "That page is not here",
    body: "The link may be old, or the file was removed. Home still has your recent work.",
    action: "Back to Home",
    log: "kibotai.error not_found",
  },
  server: {
    code: "server",
    title: "Something on our side failed",
    body: "The last action did not finish. Your saved work is still on this machine. Try again, and if it repeats, copy the log line below.",
    action: "Try again",
    log: "kibotai.error server",
  },
  offline: {
    code: "offline",
    title: "You are offline",
    body: "KibotAI cannot reach this machine's server. Check the connection, then retry. Drafts you already saved stay put.",
    action: "Retry",
    log: "kibotai.error offline",
  },
  rate_limit: {
    code: "rate_limit",
    title: "The provider asked us to slow down",
    body: "Wait a moment and send again. Nothing was submitted outside this app.",
    action: "Retry",
    log: "kibotai.error rate_limit",
  },
  invalid_key: {
    code: "invalid_key",
    title: "That key was rejected",
    body: "The provider did not accept the key. Check the pasted value in Settings. The full key is never shown again.",
    action: "Open API keys",
    log: "kibotai.error invalid_key",
  },
  provider_down: {
    code: "provider_down",
    title: "The provider is not responding",
    body: "The model service did not answer. Retry once. If it still fails, pick another model or try later.",
    action: "Retry",
    log: "kibotai.error provider_down",
  },
  permission_denied: {
    code: "permission_denied",
    title: "That action is not allowed",
    body: "This agent does not have permission, or you denied it. A denial stays in place until you grant it again in Settings.",
    action: "Review permissions",
    log: "kibotai.error permission_denied",
  },
  no_key: {
    code: "no_key",
    title: "No API key is set",
    body: "Open Settings and add a key for the provider this agent uses.",
    action: "Open API keys",
    log: "kibotai.error no_key",
  },
};

export function logError(code: ErrorCode, detail?: string) {
  const line = ERRORS[code].log;
  console.info(detail ? `${line} ${detail}` : line);
}

export function errorCodeFromStatus(status: number, message = ""): ErrorCode {
  const text = message.toLowerCase();
  if (status === 401 || status === 403 || /permission|denied/.test(text)) return "permission_denied";
  if (status === 404) return "not_found";
  if (status === 429 || /rate/.test(text)) return "rate_limit";
  if (/column .+ does not exist|prisma|invocation/.test(text)) return "server";
  if (/no api key|needs a chat model|add a provider key/.test(text)) return "no_key";
  if (/key|unauthorized|invalid api/.test(text)) return "invalid_key";
  if (status >= 500 || /unavailable|timeout|provider/.test(text)) return "provider_down";
  if (typeof navigator !== "undefined" && navigator.onLine === false) return "offline";
  return "server";
}
