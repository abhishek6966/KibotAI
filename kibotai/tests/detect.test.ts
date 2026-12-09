import { describe, expect, it } from "vitest";
import { detectPrefix } from "@/lib/providers/detect";
import { ChooseProviderError, resolveKey } from "@/lib/providers/keys";
import { classifyModel } from "@/lib/providers/classify";
import { assignUseCases } from "@/lib/providers/assign";
import { encryptSecret, decryptSecret } from "@/lib/crypto";

describe("key prefixes", () => {
  it("recognizes provider shapes", () => {
    expect(detectPrefix("sk-ant-abc")).toBe("anthropic");
    expect(detectPrefix("sk-or-abc")).toBe("openrouter");
    expect(detectPrefix("gsk_abc")).toBe("groq");
    expect(detectPrefix("xai-abc")).toBe("xai");
    expect(detectPrefix("AIzaSyabc")).toBe("google");
    expect(detectPrefix("AQ.google-oauth-style-token")).toBe("google");
    expect(detectPrefix("pplx-abc")).toBe("perplexity");
    expect(detectPrefix("r8_abc")).toBe("replicate");
    expect(detectPrefix("sk-proj-abc")).toBe("openai");
    expect(detectPrefix("sk-livekey")).toBe("ambiguous");
    expect(detectPrefix("hf_exampletoken")).toBe("huggingface");
    expect(detectPrefix("nvapi-exampletoken")).toBe("nvidia");
    expect(detectPrefix("csk-exampletoken")).toBe("cerebras");
    expect(detectPrefix("fw_exampletoken")).toBe("fireworks");
    expect(detectPrefix("AKIAIOSFODNN7EXAMPLE")).toBe("bedrock");
    expect(detectPrefix("http://127.0.0.1:11434")).toBe("ollama");
    expect(detectPrefix(JSON.stringify({ type: "service_account", client_email: "a@b.iam.gserviceaccount.com", private_key: "x" }))).toBe("vertex");
  });

  it("sends AQ. keys to Google and never to Mistral", async () => {
    const calls: string[] = [];
    const fetchImpl = async (url: string, init?: RequestInit) => {
      calls.push(String(url));
      const headers = new Headers(init?.headers);
      if (String(url).includes("generativelanguage") && headers.get("x-goog-api-key")) {
        return new Response(JSON.stringify({ models: [{ name: "models/gemini-2.5-flash", displayName: "Gemini 2.5 Flash" }] }), { status: 200 });
      }
      return new Response("{}", { status: 401 });
    };
    const resolved = await resolveKey("AQ.example-google-key-value", fetchImpl as typeof fetch);
    expect(resolved.provider).toBe("google");
    expect(calls.some((url) => url.includes("mistral") || url.includes("together") || url.includes("fal.ai"))).toBe(false);
  });

  it("asks for a provider instead of probing an ambiguous sk- key", async () => {
    const fetchImpl = async () => {
      throw new Error("should not probe");
    };
    await expect(resolveKey("sk-livekey-not-a-project-key", fetchImpl as typeof fetch)).rejects.toBeInstanceOf(ChooseProviderError);
  });
});

describe("classification", () => {
  it("assigns an image model to images and a chat model to chat", () => {
    const models = [
      classifyModel("openai", { id: "gpt-4.1-mini" }),
      classifyModel("openai", { id: "gpt-image-1" }),
      classifyModel("google", { id: "veo-3.0" }),
    ];
    const assigned = assignUseCases(models);
    expect(assigned.images).toBe("openai:gpt-image-1");
    expect(assigned.video).toBe("google:veo-3.0");
    expect(assigned.chat).toContain("gpt-4.1-mini");
  });
});

describe("encryption", () => {
  it("round-trips and does not echo the plaintext", () => {
    process.env.ENCRYPTION_SECRET = "test-secret-test-secret-test-secret";
    const cipher = encryptSecret("sk-ant-super-secret-value");
    expect(cipher).not.toContain("sk-ant");
    expect(decryptSecret(cipher)).toBe("sk-ant-super-secret-value");
  });
});
