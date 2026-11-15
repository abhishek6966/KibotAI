import { generateKeyPairSync } from "node:crypto";
import { describe, expect, it } from "vitest";
import { classifyAll } from "@/lib/providers/assign";
import { completeChat } from "@/lib/providers/chat";
import { resolveKey } from "@/lib/providers/keys";
import { pickModel } from "@/lib/providers/router";
import type { FetchLike } from "@/lib/providers/types";

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

describe("live key path with mocked providers", () => {
  it("lists Hugging Face and NVIDIA models and chats through their OpenAI-compatible bases", async () => {
    const seen: { url: string; authorization: string }[] = [];
    const fetchImpl: FetchLike = async (url, init) => {
      const headers = new Headers(init?.headers);
      seen.push({ url: String(url), authorization: headers.get("authorization") ?? "" });
      if (String(url).endsWith("/models")) return json({ data: [{ id: "demo-chat", name: "Demo chat" }] });
      if (String(url).endsWith("/chat/completions")) return json({ choices: [{ message: { content: "ok" } }], usage: { prompt_tokens: 1, completion_tokens: 1 } });
      return json({}, 404);
    };
    const hf = await resolveKey("hf_exampletokenvalue", fetchImpl);
    expect(hf.provider).toBe("huggingface");
    expect(seen.some((call) => call.url.startsWith("https://router.huggingface.co/v1/models") && call.authorization === "Bearer hf_exampletokenvalue")).toBe(true);
    const nv = await resolveKey("nvapi-exampletokenvalue", fetchImpl);
    expect(nv.provider).toBe("nvidia");
    expect(seen.some((call) => call.url.startsWith("https://integrate.api.nvidia.com/v1/models"))).toBe(true);
    const reply = await completeChat({ provider: "huggingface", modelId: "demo-chat", key: "hf_exampletokenvalue", messages: [{ role: "user", content: "hi" }], fetchImpl });
    expect(reply.text).toBe("ok");
    expect(seen.some((call) => call.url === "https://router.huggingface.co/v1/chat/completions")).toBe(true);
  });

  it("sends an AQ. Gemini chat with x-goog-api-key and lets Northstar pick the cached model", async () => {
    const headersSeen: string[] = [];
    const fetchImpl: FetchLike = async (url, init) => {
      const headers = new Headers(init?.headers);
      headersSeen.push(`${headers.get("x-goog-api-key") ?? ""} ${String(url)}`);
      if (String(url).includes(":generateContent") && headers.get("x-goog-api-key")) return json({ candidates: [{ content: { parts: [{ text: "hello" }] } }] });
      if (String(url).includes("/models") && headers.get("x-goog-api-key")) return json({ models: [{ name: "models/gemini-2.5-flash", displayName: "Gemini 2.5 Flash" }] });
      return json({}, 401);
    };
    const resolved = await resolveKey("AQ.example-google-key-value", fetchImpl);
    const models = classifyAll(resolved.provider, resolved.models);
    const pick = pickModel(models, "chat");
    expect(pick?.modelId).toContain("gemini-2.5-flash");
    const reply = await completeChat({ provider: "google", modelId: pick!.modelId, key: "AQ.example-google-key-value", messages: [{ role: "user", content: "hi" }], fetchImpl });
    expect(reply.text).toBe("hello");
    expect(headersSeen.some((line) => line.startsWith("AQ.example-google-key-value"))).toBe(true);
  });

  it("calls Azure with api-key and Bedrock with SigV4", async () => {
    const seen: { url: string; auth: string; apiKey: string }[] = [];
    const fetchImpl: FetchLike = async (url, init) => {
      const headers = new Headers(init?.headers);
      seen.push({ url: String(url), auth: headers.get("authorization") ?? "", apiKey: headers.get("api-key") ?? "" });
      if (String(url).includes("openai.azure.com")) return json({ data: [{ id: "gpt-4o", name: "gpt-4o" }] });
      if (String(url).includes("bedrock.")) return json({ modelSummaries: [{ modelId: "anthropic.claude-3", modelName: "Claude 3" }] });
      return json({}, 404);
    };
    const azure = await resolveKey("azure-key-value-1234", fetchImpl, { provider: "azure", baseUrl: "https://example.openai.azure.com" });
    expect(azure.provider).toBe("azure");
    expect(azure.models[0]?.id).toBe("gpt-4o");
    expect(seen.some((call) => call.url.startsWith("https://example.openai.azure.com/openai/models") && call.apiKey === "azure-key-value-1234")).toBe(true);
    const bedrock = await resolveKey("AKIAIOSFODNN7EXAMPLE", fetchImpl, { provider: "bedrock", secret: "wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY", region: "us-east-1" });
    expect(bedrock.models[0]?.id).toBe("anthropic.claude-3");
    expect(seen.some((call) => call.url === "https://bedrock.us-east-1.amazonaws.com/foundation-models" && call.auth.startsWith("AWS4-HMAC-SHA256"))).toBe(true);
  });

  it("exchanges a Vertex service account for a bearer token before listing models", async () => {
    const { privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
    const pem = privateKey.export({ type: "pkcs8", format: "pem" }).toString();
    const key = JSON.stringify({ type: "service_account", client_email: "a@b.iam.gserviceaccount.com", private_key: pem, project_id: "demo", token_uri: "https://oauth2.googleapis.com/token" });
    const fetchImpl: FetchLike = async (url, init) => {
      if (String(url).includes("oauth2.googleapis.com")) {
        expect(String(init?.body)).toContain("grant_type=urn:ietf:params:oauth:grant-type:jwt-bearer");
        return json({ access_token: "ya29.token" });
      }
      const headers = new Headers(init?.headers);
      expect(headers.get("authorization")).toBe("Bearer ya29.token");
      return json({ publisherModels: [{ name: "publishers/google/models/gemini-2.5-flash", displayName: "Gemini 2.5 Flash" }] });
    };
    const resolved = await resolveKey(key, fetchImpl);
    expect(resolved.provider).toBe("vertex");
    expect(resolved.models[0]?.id).toBe("gemini-2.5-flash");
  });
});
