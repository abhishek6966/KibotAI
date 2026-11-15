import { describe, expect, it } from "vitest";
import { streamChat } from "@/lib/providers/chat";
import { streamTurn } from "@/lib/gateway/stream-turn";
import { fanout } from "@/lib/gateway/fanout";
import { generateImage } from "@/lib/providers/images";
import { runAgentTurn } from "@/lib/agents/runtime";
import type { ClassifiedModel } from "@/lib/providers/types";

function sse(body: string, status = 200) {
  return new Response(new ReadableStream({ start(controller) { controller.enqueue(new TextEncoder().encode(body)); controller.close(); } }), { status, headers: { "Content-Type": "text/event-stream" } });
}

const mini: ClassifiedModel = { provider: "openai", modelId: "gpt-test-mini", displayName: "gpt-test-mini", capabilities: ["chat"], speed: "fast", cost: "low" };
const backup: ClassifiedModel = { provider: "groq", modelId: "llama-test", displayName: "llama-test", capabilities: ["chat"], speed: "fast", cost: "low" };

describe("mocked provider gateway", () => {
  it("streams chat deltas without buffering the whole reply", async () => {
    const fetchImpl = async () => sse('data: {"choices":[{"delta":{"content":"Hel"}}]}\n\ndata: {"choices":[{"delta":{"content":"lo"}}]}\n\ndata: [DONE]\n\n');
    let text = "";
    for await (const event of streamChat({ provider: "openai", modelId: "gpt-test-mini", key: "sk-test", messages: [{ role: "user", content: "hi" }], fetchImpl: fetchImpl as typeof fetch })) {
      if (event.type === "delta") text += event.text;
    }
    expect(text).toBe("Hello");
  });

  it("fans compare streams out together", async () => {
    async function* one() { yield "a"; }
    async function* two() { yield "b"; }
    const seen: string[] = [];
    for await (const item of fanout([one, two])) seen.push(item);
    expect(seen.sort()).toEqual(["a", "b"]);
  });

  it("falls back when the first model errors", async () => {
    const fetchImpl = async (url: string) => {
      if (String(url).includes("api.openai.com")) return new Response("no", { status: 500 });
      return sse('data: {"choices":[{"delta":{"content":"backup"}}]}\n\ndata: [DONE]\n\n');
    };
    const events = [];
    for await (const event of streamTurn({
      chain: [mini, backup],
      keys: new Map([["openai", "sk-test"], ["groq", "gsk_test"]]),
      messages: [{ role: "user", content: "hi" }],
      fetchImpl: fetchImpl as typeof fetch,
    })) events.push(event);
    expect(events.some((event) => event.type === "fallback")).toBe(true);
    expect(events.some((event) => event.type === "done" && event.text === "backup")).toBe(true);
  });

  it("falls back immediately when the first provider returns 429", async () => {
    let primaryCalls = 0;
    const fetchImpl = async (url: string) => {
      if (String(url).includes("api.openai.com")) {
        primaryCalls += 1;
        return new Response("rate limit", { status: 429 });
      }
      return sse('data: {"choices":[{"delta":{"content":"backup"}}]}\n\ndata: [DONE]\n\n');
    };
    const events = [];
    for await (const event of streamTurn({
      chain: [mini, backup],
      keys: new Map([["openai", "sk-test"], ["groq", "gsk_test"]]),
      messages: [{ role: "user", content: "hi" }],
      fetchImpl: fetchImpl as typeof fetch,
    })) events.push(event);
    expect(primaryCalls).toBe(1);
    expect(events.some((event) => event.type === "done" && event.text === "backup")).toBe(true);
  });

  it("tries the other configured providers after NVIDIA and Groq fail", async () => {
    const nvidia: ClassifiedModel = { ...mini, provider: "nvidia", modelId: "meta/test-chat" };
    const groq: ClassifiedModel = { ...backup, modelId: "llama-test" };
    const google: ClassifiedModel = { ...mini, provider: "google", modelId: "gemini-test" };
    const calls: string[] = [];
    const fetchImpl = async (url: string) => {
      if (url.includes("integrate.api.nvidia.com")) {
        calls.push("nvidia");
        return new Response("unauthorized", { status: 401 });
      }
      if (url.includes("api.groq.com")) {
        calls.push("groq");
        return new Response("rate limit", { status: 429 });
      }
      calls.push("google");
      return sse('data: {"candidates":[{"content":{"parts":[{"text":"Google fallback"}]}}]}\n\n');
    };
    const events = [];
    for await (const event of streamTurn({
      chain: [nvidia, groq, google],
      keys: new Map([["nvidia", "nv-test"], ["groq", "gsk-test"], ["google", "AQ.test-google-key"]]),
      messages: [{ role: "user", content: "What is a cow?" }],
      fetchImpl: fetchImpl as typeof fetch,
    })) events.push(event);

    expect(calls).toEqual(["nvidia", "groq", "google"]);
    expect(events.some((event) => event.type === "done" && event.text === "Google fallback")).toBe(true);
  });

  it("reports safe outcomes when every configured provider fails", async () => {
    const nvidia: ClassifiedModel = { ...mini, provider: "nvidia", modelId: "meta/test-chat" };
    const groq: ClassifiedModel = { ...backup, modelId: "llama-test" };
    const google: ClassifiedModel = { ...mini, provider: "google", modelId: "gemini-test" };
    const fetchImpl = async (url: string) => {
      if (url.includes("integrate.api.nvidia.com")) return new Response("unauthorized", { status: 401 });
      if (url.includes("api.groq.com")) return new Response("rate limit", { status: 429 });
      return new Response("API key not valid", { status: 400 });
    };
    const consume = async () => {
      const events = [];
      for await (const _event of streamTurn({
        chain: [nvidia, groq, google],
        keys: new Map([["nvidia", "nv-test"], ["groq", "gsk-test"], ["google", "AQ.test-google-key"]]),
        messages: [{ role: "user", content: "What is a cow?" }],
        fetchImpl: fetchImpl as typeof fetch,
      })) events.push(_event);
      return events;
    };

    await expect(consume()).rejects.toThrow(
      "KibotAI tried these providers: nvidia (key or permission rejected); groq (rate limited); google (key or permission rejected).",
    );
  });

  it("decodes a mocked image response", async () => {
    const png = Buffer.from("image-bytes").toString("base64");
    const fetchImpl = async () => new Response(JSON.stringify({ data: [{ b64_json: png }] }), { status: 200, headers: { "Content-Type": "application/json" } });
    const file = await generateImage({ provider: "openai", modelId: "gpt-image-1", key: "sk-test", prompt: "linen", fetchImpl: fetchImpl as typeof fetch });
    expect(file.bytes.toString()).toBe("image-bytes");
  });

  it("sends Google image-generation keys in the API-key header", async () => {
    let requestUrl = "";
    let apiKeyHeader = "";
    const encoded = Buffer.from("google-image").toString("base64");
    const fetchImpl = async (url: string, init?: RequestInit) => {
      requestUrl = url;
      apiKeyHeader = new Headers(init?.headers).get("x-goog-api-key") ?? "";
      return new Response(JSON.stringify({
        candidates: [{ content: { parts: [{ inlineData: { mimeType: "image/png", data: encoded } }] } }],
      }), { status: 200, headers: { "Content-Type": "application/json" } });
    };
    const file = await generateImage({
      provider: "google",
      modelId: "gemini-3.1-flash-image-preview",
      key: "AQ.test-google-auth-key",
      prompt: "world in the sky",
      fetchImpl: fetchImpl as typeof fetch,
    });

    expect(apiKeyHeader).toBe("AQ.test-google-auth-key");
    expect(requestUrl).not.toContain("key=");
    expect(file.bytes.toString()).toBe("google-image");
  });

  it("delegates from one agent to another", async () => {
    const result = await runAgentTurn({
      agent: { id: "a", name: "Ada", instructions: "Lead", tools: ["delegate"], memories: [] },
      siblings: [{ id: "b", name: "Juniper", instructions: "Edit", tools: [], memories: [] }],
      history: [],
      userText: "Edit the line",
      complete: async (messages) => {
        const last = messages.at(-1)?.content ?? "";
        if (last.includes("specialist task")) return "Edited.";
        if (last.startsWith("Edit")) return "DELEGATE: Juniper | edit the line";
        return "Final: Edited.";
      },
    });
    expect(result.delegations[0]?.to).toBe("Juniper");
    expect(result.text).toContain("Edited");
  });
});
