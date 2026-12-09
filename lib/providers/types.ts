export const PROVIDER_IDS = [
  "openai",
  "anthropic",
  "google",
  "groq",
  "xai",
  "openrouter",
  "deepseek",
  "mistral",
  "perplexity",
  "together",
  "fal",
  "replicate",
  "huggingface",
  "nvidia",
  "bedrock",
  "azure",
  "vertex",
  "cohere",
  "ai21",
  "cerebras",
  "sambanova",
  "fireworks",
  "deepinfra",
  "novita",
  "hyperbolic",
  "lambda",
  "moonshot",
  "zhipu",
  "qwen",
  "baidu",
  "minimax",
  "yi",
  "reka",
  "stability",
  "bfl",
  "ideogram",
  "recraft",
  "leonardo",
  "runway",
  "luma",
  "elevenlabs",
  "deepgram",
  "assemblyai",
  "voyage",
  "jina",
  "ollama",
  "custom",
] as const;

export type ProviderId = (typeof PROVIDER_IDS)[number];

export const USE_CASES = [
  "chat",
  "code",
  "research",
  "images",
  "video",
  "slides",
  "websites",
  "documents",
  "agents",
] as const;

export type UseCase = (typeof USE_CASES)[number];

export const CAPABILITIES = [
  "chat",
  "reasoning",
  "code",
  "vision",
  "image",
  "video",
  "tts",
  "stt",
  "embeddings",
] as const;

export type Capability = (typeof CAPABILITIES)[number];

export type RawModel = {
  id: string;
  name?: string;
  context?: number;
  typeHint?: string;
};

export type ClassifiedModel = {
  provider: ProviderId;
  modelId: string;
  displayName: string;
  capabilities: Capability[];
  speed: "fast" | "medium" | "slow";
  cost: "low" | "medium" | "high";
  context?: number;
};

export type ChatContentPart =
  | { type: "text"; text: string }
  | { type: "image"; mime: string; data: string };

export type ChatMessage = {
  role: "system" | "user" | "assistant";
  content: string;
  images?: { mime: string; data: string }[];
};

export type TokenUsage = { promptTokens: number; completionTokens: number };

export type StreamEvent =
  | { type: "delta"; text: string }
  | { type: "usage"; usage: TokenUsage }
  | { type: "error"; message: string };

export type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

export class ProviderError extends Error {
  status: number;
  provider: string;
  retryable: boolean;

  constructor(message: string, status: number, provider: string, retryable = false) {
    super(message);
    this.name = "ProviderError";
    this.status = status;
    this.provider = provider;
    this.retryable = retryable;
  }
}
