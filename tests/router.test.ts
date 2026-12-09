import { describe, expect, it } from "vitest";
import { classifyIntent, imageModelCandidates, imagePromptForCorrection, isImageCorrection, selectChatModels } from "@/lib/providers/router";
import type { ClassifiedModel } from "@/lib/providers/types";

const model = (provider: ClassifiedModel["provider"], modelId: string, speed: ClassifiedModel["speed"] = "medium"): ClassifiedModel => ({
  provider,
  modelId,
  displayName: modelId,
  capabilities: ["chat"],
  speed,
  cost: "low",
});

describe("chat model selection", () => {
  it("routes explicit image-file requests to image generation but not image complaints", () => {
    expect(classifyIntent("give cow.png file")).toBe("images");
    expect(classifyIntent("give me a cow JPEG file")).toBe("images");
    expect(classifyIntent("generate me a cow image")).toBe("images");
    expect(classifyIntent("draw a cow")).toBe("images");
    expect(classifyIntent("it is just text, not a PNG image")).toBe("chat");
    expect(isImageCorrection("its not working its just a text not png image")).toBe(true);
    expect(imagePromptForCorrection("its not working its just a text not png image", "give cow.png file")).toBe("give cow.png file");
    expect(imagePromptForCorrection("its not working", "what is a cow")).toBeNull();
  });

  it("tries stable image models before previews and keeps same-provider alternatives", () => {
    const models = [
      { ...model("google", "gemini-3.1-flash-image-preview"), capabilities: ["image"] as ClassifiedModel["capabilities"] },
      { ...model("google", "gemini-2.5-flash-image"), capabilities: ["image"] as ClassifiedModel["capabilities"] },
      { ...model("google", "gemini-3.1-flash-image"), capabilities: ["image"] as ClassifiedModel["capabilities"] },
      model("groq", "chat-only-model"),
    ];

    expect(imageModelCandidates(models, new Set(["google"])).map((item) => item.modelId)).toEqual([
      "gemini-3.1-flash-image",
      "gemini-2.5-flash-image",
      "gemini-3.1-flash-image-preview",
    ]);
  });

  it("ignores cached models whose providers have no active key", () => {
    const models = [
      model("huggingface", "Qwen/Qwen3.8-2.4T-A95B", "fast"),
      model("nvidia", "nvidia-chat"),
      model("groq", "groq-chat"),
      model("google", "google-chat"),
    ];

    const choice = selectChatModels(
      models,
      "what is a cow",
      "auto",
      "huggingface:Qwen/Qwen3.8-2.4T-A95B",
      new Set(["nvidia", "groq", "google"]),
    );

    expect(choice.primary?.provider).not.toBe("huggingface");
    expect(choice.chain.map((item) => item.provider)).toEqual(expect.arrayContaining(["nvidia", "groq", "google"]));
    expect(choice.chain.some((item) => item.provider === "huggingface")).toBe(false);
  });
});
