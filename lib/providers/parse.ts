import type { RawModel, TokenUsage } from "@/lib/providers/types";

export type SseEvent = { event: string; data: string };

export async function* readSseEvents(body: ReadableStream<Uint8Array>): AsyncGenerator<SseEvent> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const blocks = buffer.split(/\n\n/);
      buffer = blocks.pop() ?? "";
      for (const block of blocks) {
        let event = "message";
        const dataLines: string[] = [];
        for (const line of block.split(/\r?\n/)) {
          if (!line || line.startsWith(":")) continue;
          if (line.startsWith("event:")) event = line.slice(6).trim();
          else if (line.startsWith("data:")) dataLines.push(line.slice(5).trim());
        }
        if (dataLines.length) yield { event, data: dataLines.join("\n") };
      }
    }
  } finally {
    reader.releaseLock();
  }
}

export function parseModelList(payload: unknown): RawModel[] {
  if (!payload || typeof payload !== "object") return [];
  const record = payload as Record<string, unknown>;
  const list = Array.isArray(payload)
    ? payload
    : Array.isArray(record.data)
      ? record.data
      : Array.isArray(record.models)
        ? record.models
        : Array.isArray(record.results)
          ? record.results
          : [];

  const models: RawModel[] = [];
  for (const item of list) {
    if (!item || typeof item !== "object") continue;
    const row = item as Record<string, unknown>;
    if (typeof row.owner === "string" && typeof row.name === "string" && !row.id) {
      models.push({
        id: `${row.owner}/${row.name}`,
        name: String(row.name),
        typeHint: typeof row.description === "string" ? row.description : undefined,
      });
      continue;
    }
    const nameField = row.name;
    const id =
      typeof row.id === "string"
        ? row.id
        : typeof nameField === "string" && nameField.startsWith("models/")
          ? nameField.slice("models/".length)
          : typeof nameField === "string"
            ? nameField
            : "";
    if (!id) continue;
    const context =
      typeof row.context_length === "number"
        ? row.context_length
        : typeof row.context_window === "number"
          ? row.context_window
          : typeof row.inputTokenLimit === "number"
            ? row.inputTokenLimit
            : undefined;
    const typeHint =
      (typeof row.type === "string" && row.type) ||
      (typeof row.object === "string" && row.object) ||
      (Array.isArray(row.supportedGenerationMethods) ? row.supportedGenerationMethods.join(" ") : undefined);
    const display =
      (typeof row.display_name === "string" && row.display_name) ||
      (typeof row.displayName === "string" && row.displayName) ||
      (typeof nameField === "string" && !nameField.startsWith("models/") ? nameField : undefined);
    models.push({ id, name: display || id, context, typeHint });
  }
  return models;
}

export function usageFromUnknown(value: unknown): TokenUsage | null {
  if (!value || typeof value !== "object") return null;
  const row = value as Record<string, unknown>;
  const prompt = numberFrom(row.prompt_tokens ?? row.input_tokens ?? row.promptTokenCount);
  const completion = numberFrom(row.completion_tokens ?? row.output_tokens ?? row.candidatesTokenCount);
  if (prompt === null && completion === null) return null;
  return { promptTokens: prompt ?? 0, completionTokens: completion ?? 0 };
}

function numberFrom(value: unknown) {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

export function openAiDelta(payload: unknown): { text: string; usage: TokenUsage | null } {
  if (!payload || typeof payload !== "object") return { text: "", usage: null };
  const row = payload as Record<string, unknown>;
  const choice = Array.isArray(row.choices) ? (row.choices[0] as Record<string, unknown> | undefined) : undefined;
  const delta = choice && typeof choice.delta === "object" && choice.delta ? (choice.delta as Record<string, unknown>) : undefined;
  const message = choice && typeof choice.message === "object" && choice.message ? (choice.message as Record<string, unknown>) : undefined;
  const text = stringFrom(delta?.content) || stringFrom(delta?.reasoning_content) || stringFrom(message?.content);
  return { text, usage: usageFromUnknown(row.usage) };
}

export function anthropicDelta(event: string, payload: unknown): { text: string; usage: TokenUsage | null } {
  if (!payload || typeof payload !== "object") return { text: "", usage: null };
  const row = payload as Record<string, unknown>;
  if (event === "content_block_delta" && row.delta && typeof row.delta === "object") {
    const delta = row.delta as Record<string, unknown>;
    return { text: stringFrom(delta.text), usage: null };
  }
  if (event === "message_start" && row.message && typeof row.message === "object") {
    return { text: "", usage: usageFromUnknown((row.message as Record<string, unknown>).usage) };
  }
  if (event === "message_delta") return { text: "", usage: usageFromUnknown(row.usage) };
  return { text: "", usage: null };
}

export function geminiText(payload: unknown): { text: string; usage: TokenUsage | null } {
  if (!payload || typeof payload !== "object") return { text: "", usage: null };
  const row = payload as Record<string, unknown>;
  const candidates = Array.isArray(row.candidates) ? row.candidates : [];
  const first = candidates[0] as Record<string, unknown> | undefined;
  const content = first && typeof first.content === "object" && first.content ? (first.content as Record<string, unknown>) : undefined;
  const parts = content && Array.isArray(content.parts) ? content.parts : [];
  const text = parts
    .map((part) => (part && typeof part === "object" ? stringFrom((part as Record<string, unknown>).text) : ""))
    .join("");
  return { text, usage: usageFromUnknown(row.usageMetadata) };
}

export function anthropicCompleteText(payload: unknown) {
  if (!payload || typeof payload !== "object") return { text: "", usage: null as TokenUsage | null };
  const row = payload as Record<string, unknown>;
  const parts = Array.isArray(row.content) ? row.content : [];
  const text = parts
    .map((part) => (part && typeof part === "object" ? stringFrom((part as Record<string, unknown>).text) : ""))
    .join("");
  return { text, usage: usageFromUnknown(row.usage) };
}

function stringFrom(value: unknown) {
  return typeof value === "string" ? value : "";
}
