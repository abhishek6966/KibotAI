export type ProbeKind = "llm" | "image" | "embeddings" | "tts" | "stt";

export type ProbeResult = { kind: ProbeKind; ok: boolean; detail: string };

type FetchLike = (url: string, init?: RequestInit) => Promise<Response>;

export async function probeProvider(input: {
  kind: ProbeKind;
  endpoint: string;
  key?: string;
  fetchImpl?: FetchLike;
}): Promise<ProbeResult> {
  if (!input.key) return { kind: input.kind, ok: false, detail: "No key saved for this provider." };
  const fetchImpl = input.fetchImpl ?? fetch;
  try {
    const response = await fetchImpl(input.endpoint, {
      method: "POST",
      headers: { Authorization: `Bearer ${input.key}`, "Content-Type": "application/json" },
      body: JSON.stringify(bodyFor(input.kind)),
    });
    if (!response.ok) return { kind: input.kind, ok: false, detail: `Provider returned ${response.status}.` };
    return { kind: input.kind, ok: true, detail: "Connection succeeded." };
  } catch (error) {
    return { kind: input.kind, ok: false, detail: error instanceof Error ? error.message : "Connection failed." };
  }
}

function bodyFor(kind: ProbeKind) {
  if (kind === "llm") return { messages: [{ role: "user", content: "Reply with ok." }], max_tokens: 4 };
  if (kind === "image") return { prompt: "a single grey square", n: 1 };
  if (kind === "embeddings") return { input: "kibotai" };
  if (kind === "tts") return { input: "ok", voice: "alloy" };
  return { file: "ping" };
}
