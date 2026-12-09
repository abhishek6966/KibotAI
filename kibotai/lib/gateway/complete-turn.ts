import { ProviderError, type ChatMessage, type ClassifiedModel } from "@/lib/providers/types";

export type ChatCompletion = { text: string; promptTokens: number; completionTokens: number };
export type CompletedTurn = ChatCompletion & { model: ClassifiedModel };

export async function completeTurn(options: {
  chain: ClassifiedModel[];
  keys: Map<string, string>;
  messages: ChatMessage[];
  complete: (model: ClassifiedModel, key: string, messages: ChatMessage[]) => Promise<ChatCompletion>;
}): Promise<CompletedTurn> {
  let lastError: unknown = new Error("No model could answer.");

  for (const model of options.chain) {
    const key = options.keys.get(model.provider);
    if (!key) {
      lastError = new Error(`No key stored for ${model.provider}.`);
      continue;
    }

    for (let attempt = 0; attempt < 2; attempt += 1) {
      try {
        return { model, ...(await options.complete(model, key, options.messages)) };
      } catch (error) {
        lastError = error;
        const retryable = error instanceof ProviderError ? error.retryable : true;
        const rateLimited = error instanceof ProviderError && error.status === 429;
        if (!retryable || rateLimited || attempt === 1) break;
      }
    }
  }

  throw lastError;
}
