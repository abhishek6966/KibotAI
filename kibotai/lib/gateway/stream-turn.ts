import { streamChat } from "@/lib/providers/chat";
import { ProviderError, type ChatMessage, type ClassifiedModel, type ProviderId } from "@/lib/providers/types";
import { safeError } from "@/lib/redact";

export type TurnEvent =
  | { type: "delta"; text: string; provider: ProviderId; modelId: string }
  | { type: "usage"; provider: ProviderId; modelId: string; promptTokens: number; completionTokens: number }
  | { type: "fallback"; from: string; to: string; message: string }
  | { type: "done"; provider: ProviderId; modelId: string; text: string };


export async function* streamTurn(options: {
  chain: ClassifiedModel[];
  keys: Map<string, string>;
  messages: ChatMessage[];
  signal?: AbortSignal;
  fetchImpl?: typeof fetch;
}): AsyncGenerator<TurnEvent> {
  let lastError = "No model could answer.";
  const failures: string[] = [];
  for (let index = 0; index < options.chain.length; index += 1) {
    const model = options.chain[index];
    const key = options.keys.get(model.provider);
    if (!key) {
      lastError = `No key stored for ${model.provider}.`;
      failures.push(`${model.provider} (no active key)`);
      continue;
    }
    let finished = false;
    let modelError: unknown;
    for (let attempt = 0; attempt < 2 && !finished; attempt += 1) {
      let yielded = false;
      try {
        const result = yield* once(model, key, options.messages, options.signal, options.fetchImpl, () => {
          yielded = true;
        });
        yield { type: "done", provider: model.provider, modelId: model.modelId, text: result };
        finished = true;
      } catch (error) {
        lastError = safeError(error);
        modelError = error;
        const retryable = error instanceof ProviderError ? error.retryable : true;
        const rateLimited = error instanceof ProviderError && error.status === 429;
        if (yielded) throw new Error(lastError);
        if (!retryable || rateLimited || attempt === 1) break;
      }
    }
    if (finished) return;
    if (modelError) failures.push(`${model.provider} (${failureReason(modelError)})`);
    const next = options.chain[index + 1];
    if (next) {
      yield {
        type: "fallback",
        from: `${model.provider}:${model.modelId}`,
        to: `${next.provider}:${next.modelId}`,
        message: lastError,
      };
    }
  }
  throw new Error(failures.length ? `KibotAI tried these providers: ${failures.join("; ")}.` : lastError);
}

function failureReason(error: unknown) {
  if (error instanceof ProviderError) {
    const message = error.message.toLowerCase();
    if (error.status === 401 || error.status === 403 || /api key not valid|invalid api key|unauthorized/i.test(message)) return "key or permission rejected";
    if (error.status === 429) return "rate limited";
    if (error.status === 0) return "unreachable";
    if (error.status >= 500) return `temporarily unavailable (HTTP ${error.status})`;
    return `HTTP ${error.status}`;
  }
  if (error instanceof Error && /network|could not reach|failed to fetch|fetch failed|ECONN|ENOTFOUND|ETIMEDOUT/i.test(error.message)) return "unreachable";
  return "request failed";
}

async function* once(
  model: ClassifiedModel,
  key: string,
  messages: ChatMessage[],
  signal: AbortSignal | undefined,
  fetchImpl: typeof fetch | undefined,
  onDelta: () => void,
): AsyncGenerator<Exclude<TurnEvent, { type: "done" } | { type: "fallback" }>, string> {
  let text = "";
  for await (const event of streamChat({ provider: model.provider, modelId: model.modelId, key, messages, signal, fetchImpl })) {
    if (event.type === "delta" && event.text) {
      text += event.text;
      onDelta();
      yield { type: "delta", text: event.text, provider: model.provider, modelId: model.modelId };
    } else if (event.type === "usage") {
      yield {
        type: "usage",
        provider: model.provider,
        modelId: model.modelId,
        promptTokens: event.usage.promptTokens,
        completionTokens: event.usage.completionTokens,
      };
    }
  }
  return text;
}
