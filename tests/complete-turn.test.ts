import { expect, it } from "vitest";
import { completeTurn } from "@/lib/gateway/complete-turn";
import { fallbackModels } from "@/lib/providers/router";
import { ProviderError, type ClassifiedModel } from "@/lib/providers/types";

const primary: ClassifiedModel = {
  provider: "openai",
  modelId: "primary-chat",
  displayName: "Primary",
  capabilities: ["chat"],
  speed: "fast",
  cost: "low",
};
const backup: ClassifiedModel = {
  provider: "groq",
  modelId: "backup-chat",
  displayName: "Backup",
  capabilities: ["chat"],
  speed: "fast",
  cost: "low",
};

it("retries a transient failure once, then completes with the next keyed model", async () => {
  const calls: string[] = [];
  const result = await completeTurn({
    chain: [primary, backup],
    keys: new Map([["openai", "primary-key"], ["groq", "backup-key"]]),
    messages: [{ role: "user", content: "hello" }],
    complete: async (model) => {
      calls.push(model.provider);
      if (model.provider === "openai") throw new TypeError("fetch failed");
      return { text: "hello from fallback", promptTokens: 2, completionTokens: 3 };
    },
  });

  expect(calls).toEqual(["openai", "openai", "groq"]);
  expect(result.model).toEqual(backup);
  expect(result.text).toBe("hello from fallback");
});

it("moves to the next provider immediately when a model is rate limited", async () => {
  const calls: string[] = [];
  const result = await completeTurn({
    chain: [primary, backup],
    keys: new Map([["openai", "primary-key"], ["groq", "backup-key"]]),
    messages: [{ role: "user", content: "hello" }],
    complete: async (model) => {
      calls.push(model.provider);
      if (model.provider === "openai") throw new ProviderError("Rate limited", 429, "openai", true);
      return { text: "hello from fallback", promptTokens: 2, completionTokens: 3 };
    },
  });

  expect(calls).toEqual(["openai", "groq"]);
  expect(result.model).toEqual(backup);
});

it("falls back to another provider when a model has no available credits", async () => {
  const calls: string[] = [];
  const result = await completeTurn({
    chain: [primary, backup],
    keys: new Map([["openai", "primary-key"], ["groq", "backup-key"]]),
    messages: [{ role: "user", content: "improve this presentation" }],
    complete: async (model) => {
      calls.push(model.provider);
      if (model.provider === "openai") throw new ProviderError("Insufficient credits", 402, "openai", false);
      return { text: "updated deck", promptTokens: 2, completionTokens: 3 };
    },
  });

  expect(calls).toEqual(["openai", "groq"]);
  expect(result.model).toEqual(backup);
});

it("prioritizes different providers in the bounded fallback chain", () => {
  const sameProviderBackup: ClassifiedModel = { ...primary, modelId: "another-openai-model" };
  const otherProviderBackup: ClassifiedModel = { ...backup, modelId: "second-groq-model" };
  const thirdProvider: ClassifiedModel = { ...backup, provider: "anthropic", modelId: "anthropic-model" };

  expect(fallbackModels([primary, sameProviderBackup, otherProviderBackup, thirdProvider], primary, "agents").map((model) => model.provider))
    .toEqual(["openai", "groq", "anthropic"]);
});
