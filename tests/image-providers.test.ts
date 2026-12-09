import { describe, expect, it } from "vitest";
import { classifyModel } from "@/lib/providers/classify";
import { imageAttemptOrder, generateImageChain } from "@/lib/providers/image-chain";
import {
  GEMINI_IMAGE_MODELS,
  NVIDIA_IMAGE_URLS,
  bytesFromImagePayload,
  generateImage,
  nvidiaImageUrls,
  pollinationsUrl,
} from "@/lib/providers/images";
import { listModels } from "@/lib/providers/keys";
import { ProviderError, type FetchLike } from "@/lib/providers/types";
import { tinyPng } from "@/lib/server/mock-media";

const PNG = tinyPng();
const PNG_B64 = PNG.toString("base64");

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

describe("image classification", () => {
  it("never treats Groq models as image models", () => {
    expect(classifyModel("groq", { id: "llama-3.3-70b" }).capabilities).not.toContain("image");
    expect(classifyModel("groq", { id: "flux-schnell" }).capabilities).not.toContain("image");
  });

  it("classifies Gemini and NVIDIA image ids", () => {
    expect(classifyModel("google", { id: "gemini-2.5-flash-image" }).capabilities).toContain("image");
    expect(classifyModel("google", { id: "gemini-2.0-flash-preview-image-generation" }).capabilities).toContain("image");
    expect(classifyModel("nvidia", { id: "black-forest-labs/flux.1-schnell", typeHint: "image" }).capabilities).toContain("image");
  });
});

describe("image attempt order", () => {
  it("skips Groq, prefers the selected keyed provider, then NVIDIA, Gemini, and Pollinations", () => {
    const keys = new Map([
      ["groq", "gsk"],
      ["nvidia", "nvapi"],
      ["google", "AIza"],
    ]);
    const order = imageAttemptOrder({ preferred: { provider: "groq", modelId: "llama" }, keys });
    expect(order.map((item) => `${item.provider}:${item.modelId}`)).toEqual([
      "nvidia:black-forest-labs/flux.1-schnell",
      ...GEMINI_IMAGE_MODELS.map((id) => `google:${id}`),
      "pollinations:flux",
    ]);
  });

  it("puts a non-Groq selection first when that key is present", () => {
    const keys = new Map([
      ["google", "AIza"],
      ["nvidia", "nvapi"],
    ]);
    const order = imageAttemptOrder({ preferred: { provider: "google", modelId: "gemini-2.5-flash-image" }, keys });
    expect(order[0]).toEqual({ provider: "google", modelId: "gemini-2.5-flash-image" });
    expect(order[1]).toEqual({ provider: "nvidia", modelId: "black-forest-labs/flux.1-schnell" });
    expect(order.at(-1)).toEqual({ provider: "pollinations", modelId: "flux" });
  });
});

describe("NVIDIA NIM images", () => {
  it("posts flux.1-schnell at ai.api.nvidia.com and reads artifacts[].base64", async () => {
    const calls: { url: string; body: unknown }[] = [];
    const fetchImpl: FetchLike = async (url, init) => {
      calls.push({ url: String(url), body: init?.body ? JSON.parse(String(init.body)) : null });
      const headers = new Headers(init?.headers);
      expect(headers.get("Authorization")).toBe("Bearer nvapi-test");
      return jsonResponse({ artifacts: [{ base64: PNG_B64 }] });
    };
    const file = await generateImage({
      provider: "nvidia",
      modelId: "black-forest-labs/flux.1-schnell",
      key: "nvapi-test",
      prompt: "a red cube",
      fetchImpl,
    });
    expect(calls[0]?.url).toBe(NVIDIA_IMAGE_URLS.flux);
    expect(calls[0]?.body).toMatchObject({ prompt: "a red cube", width: 1024, height: 1024, samples: 1, steps: 4 });
    expect(file.bytes.equals(PNG)).toBe(true);
    expect(nvidiaImageUrls("black-forest-labs/flux.1-schnell")[0]).toBe(NVIDIA_IMAGE_URLS.flux);
  });

  it("does not call integrate.api.nvidia.com/v1/images/generations", async () => {
    const urls: string[] = [];
    const fetchImpl: FetchLike = async (url) => {
      urls.push(String(url));
      return jsonResponse({ artifacts: [{ base64: PNG_B64 }] });
    };
    await generateImage({ provider: "nvidia", modelId: "flux", key: "nvapi-test", prompt: "cube", fetchImpl });
    expect(urls.some((url) => url.includes("integrate.api.nvidia.com") && url.includes("/images/"))).toBe(false);
    expect(urls[0]).toContain("ai.api.nvidia.com/v1/genai/");
  });
});

describe("Gemini image generation", () => {
  it("requests TEXT+IMAGE and parses inlineData", async () => {
    const bodies: { generationConfig?: { responseModalities?: string[] } }[] = [];
    const fetchImpl: FetchLike = async (url, init) => {
      expect(String(url)).toContain("gemini-2.5-flash-image:generateContent");
      bodies.push(JSON.parse(String(init?.body)));
      return jsonResponse({
        candidates: [{ content: { parts: [{ inlineData: { mimeType: "image/png", data: PNG_B64 } }] } }],
      });
    };
    const file = await generateImage({
      provider: "google",
      modelId: "gemini-2.5-flash-image",
      key: "AIza-test",
      prompt: "a lantern",
      fetchImpl,
    });
    expect(bodies[0]?.generationConfig?.responseModalities).toEqual(["TEXT", "IMAGE"]);
    expect(file.bytes.equals(PNG)).toBe(true);
  });

  it("parses snake_case inline_data as well", async () => {
    const fetchImpl: FetchLike = async () =>
      jsonResponse({
        candidates: [{ content: { parts: [{ inline_data: { mime_type: "image/png", data: PNG_B64 } }] } }],
      });
    const file = await generateImage({
      provider: "google",
      modelId: "gemini-2.0-flash-preview-image-generation",
      key: "AIza-test",
      prompt: "a lantern",
      fetchImpl,
    });
    expect(file.bytes.equals(PNG)).toBe(true);
  });
});

describe("NVIDIA payload parse", () => {
  it("reads artifacts[].base64", () => {
    const parsed = bytesFromImagePayload({ artifacts: [{ base64: PNG_B64 }] });
    expect(parsed?.bytes.equals(PNG)).toBe(true);
  });
});

describe("Groq", () => {
  it("refuses image generation without calling a network", async () => {
    await expect(
      generateImage({
        provider: "groq",
        modelId: "llama-3.3-70b",
        key: "gsk",
        prompt: "a cow",
        fetchImpl: async () => {
          throw new Error("must not fetch");
        },
      }),
    ).rejects.toMatchObject({ message: expect.stringMatching(/no image models/i) });
  });
});

describe("Pollinations fallback", () => {
  it("fetches image bytes from the public flux URL", async () => {
    const fetchImpl: FetchLike = async (url) => {
      expect(String(url)).toBe(pollinationsUrl("a blue beetle", 1024, 1024));
      return new Response(PNG, { headers: { "content-type": "image/png" } });
    };
    const file = await generateImageChain({
      prompt: "a blue beetle",
      keys: new Map(),
      fetchImpl,
    });
    expect(file.provider).toBe("pollinations");
    expect(file.bytes.equals(PNG)).toBe(true);
  });
});

describe("generateImageChain", () => {
  it("tries NVIDIA, then Gemini, then Pollinations, and never Groq", async () => {
    const urls: string[] = [];
    const fetchImpl: FetchLike = async (url, init) => {
      const href = String(url);
      urls.push(href);
      if (href.includes("ai.api.nvidia.com")) return new Response("nope", { status: 422 });
      if (href.includes("generativelanguage.googleapis.com")) {
        const body = JSON.parse(String(init?.body));
        expect(body.generationConfig.responseModalities).toContain("IMAGE");
        expect(body.generationConfig.responseModalities).toContain("TEXT");
        return jsonResponse({
          candidates: [{ content: { parts: [{ inline_data: { mime_type: "image/png", data: PNG_B64 } }] } }],
        });
      }
      throw new Error(`unexpected ${href}`);
    };
    const file = await generateImageChain({
      prompt: "a lighthouse",
      keys: new Map([
        ["groq", "gsk"],
        ["nvidia", "nvapi"],
        ["google", "AIza"],
      ]),
      fetchImpl,
    });
    expect(file.provider).toBe("google");
    expect(file.bytes.equals(PNG)).toBe(true);
    expect(urls.some((url) => url.includes("groq"))).toBe(false);
    expect(urls[0]).toBe(NVIDIA_IMAGE_URLS.flux);
  });

  it("surfaces provider errors instead of a placeholder when every attempt fails", async () => {
    const fetchImpl: FetchLike = async () => new Response("quota", { status: 429 });
    await expect(
      generateImageChain({
        prompt: "a cube",
        keys: new Map([["nvidia", "nvapi"]]),
        fetchImpl,
      }),
    ).rejects.toBeInstanceOf(ProviderError);
  });
});

describe("cached NVIDIA image models", () => {
  it("merges flux/sdxl/sd3 even when /models only lists chat", async () => {
    const fetchImpl: FetchLike = async (url) => {
      expect(String(url)).toContain("integrate.api.nvidia.com/v1/models");
      return jsonResponse({
        data: [
          { id: "meta/llama-3.1-8b-instruct", object: "model" },
          { id: "nvidia/llama-3.1-nemotron-70b-instruct", object: "model" },
        ],
      });
    };
    const models = await listModels("nvidia", "nvapi-test", fetchImpl);
    expect(models.map((model) => model.id)).toEqual(
      expect.arrayContaining([
        "meta/llama-3.1-8b-instruct",
        "black-forest-labs/flux.1-schnell",
        "stabilityai/stable-diffusion-xl",
        "stabilityai/stable-diffusion-3-medium",
      ]),
    );
  });
});
