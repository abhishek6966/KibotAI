import type { ProviderId, RawModel } from "@/lib/providers/types";

export type ProviderKind = "openai" | "anthropic" | "gemini" | "fal" | "replicate" | "image" | "azure" | "bedrock" | "vertex";
export type ProviderForm = "key" | "azure" | "bedrock" | "vertex" | "local" | "custom";
export type ProviderAuth = "bearer" | "x-api-key" | "key" | "token" | "query" | "header" | "none";

export type ProviderSpec = {
  id: ProviderId;
  label: string;
  kind: ProviderKind;
  base?: string;
  modelsUrl: (key: string) => string;
  auth: ProviderAuth;
  extraHeaders?: Record<string, string>;
  headerName?: string;
  /** Use `{key}` where the secret goes. Defaults to the raw key. */
  headerValue?: string;
  keyPage?: string;
  form?: ProviderForm;
  imageUrl?: string;
  fallbackModels?: RawModel[];
};
