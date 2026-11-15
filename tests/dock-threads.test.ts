import { describe, expect, it } from "vitest";
import { activityWord, blankThread, mergeTurnsById, reactInThread, restoreThread, setPaused, threadFor, withThread } from "@/lib/agents/dock-state";
import { explainSendFailure } from "@/lib/agents/send-error";

describe("per-agent dock threads", () => {
  it("reduces detailed run activity to one compact phase word", () => {
    expect(activityWord("Planner: Breaking the request into bounded tasks.")).toBe("Planning");
    expect(activityWord("Verifier/Critic: Checking the results against the request.")).toBe("Reviewing");
    expect(activityWord("Waiting for approval")).toBe("Waiting");
    expect(activityWord("Starting coordinated agents.")).toBe("Thinking");
  });

  it("restores a cached failed turn as an error state", () => {
    const restored = restoreThread({
      conversationId: "conversation-1",
      turns: [{ id: "error-1", role: "assistant", content: "", failed: true }],
      paused: false,
      draft: "",
      status: "ready",
    });
    expect(restored.status).toBe("error");
  });

  it("keeps two agents on separate threads and pauses only one", () => {
    let map = withThread({}, "ada", (thread) => ({ ...thread, turns: [{ id: "a1", role: "user", content: "hello ada" }] }));
    map = withThread(map, "juniper", (thread) => ({ ...thread, turns: [{ id: "j1", role: "user", content: "hello juniper" }] }));
    map = setPaused(map, "ada", true);
    expect(threadFor(map, "ada").turns.map((turn) => turn.content)).toEqual(["hello ada"]);
    expect(threadFor(map, "juniper").turns.map((turn) => turn.content)).toEqual(["hello juniper"]);
    expect(threadFor(map, "ada").paused).toBe(true);
    expect(threadFor(map, "juniper").paused).toBe(false);
    expect(threadFor(map, "juniper").status).toBe(blankThread().status);
  });

  it("stores a reaction on one agent's message only", () => {
    let map = withThread({}, "ada", (thread) => ({ ...thread, turns: [{ id: "a1", role: "assistant", content: "outline" }] }));
    map = withThread(map, "juniper", (thread) => ({ ...thread, turns: [{ id: "a1", role: "assistant", content: "other" }] }));
    map = reactInThread(map, "ada", "a1", "👍");
    expect(threadFor(map, "ada").turns[0].reactions).toEqual(["👍"]);
    expect(threadFor(map, "juniper").turns[0].reactions ?? []).toEqual([]);
  });

  it("merges refreshed turns by id without copying them across agents", () => {
    let map = withThread({}, "ada", (thread) => ({
      ...thread,
      turns: [{ id: "shared-id", role: "assistant", content: "Ada's answer", reactions: ["🤔"] }],
    }));
    map = withThread(map, "juniper", (thread) => ({
      ...thread,
      turns: [{ id: "shared-id", role: "assistant", content: "Juniper's answer" }],
    }));
    map = withThread(map, "ada", (thread) => ({
      ...thread,
      turns: mergeTurnsById(thread.turns, [
        { id: "shared-id", role: "assistant", content: "Ada's answer", reactions: ["👍"] },
        { id: "ada-new", role: "user", content: "only ada" },
      ]),
    }));

    expect(threadFor(map, "ada").turns).toEqual([
      { id: "shared-id", role: "assistant", content: "Ada's answer", reactions: ["👍"] },
      { id: "ada-new", role: "user", content: "only ada" },
    ]);
    expect(threadFor(map, "juniper").turns).toEqual([
      { id: "shared-id", role: "assistant", content: "Juniper's answer" },
    ]);
  });
});

describe("agent send failures", () => {
  it("names a missing key, a rejected Gemini key, and hides raw database text", () => {
    expect(explainSendFailure(400, { code: "no_model" }).title).toBe("No working model key");
    expect(explainSendFailure(401, { error: "Gemini rejected the key" }).title).toBe("Gemini rejected the key");
    const invalidGoogleKey = explainSendFailure(400, { error: "Google returned 400. API key not valid." });
    expect(invalidGoogleKey.code).toBe("invalid_key");
    expect(invalidGoogleKey.detail).toContain("Settings > API keys");
    const rateLimited = explainSendFailure(0, { error: "Groq returned 429. rate_limit_exceeded." });
    expect(rateLimited.code).toBe("rate_limit");
    const rejectedProviderKey = explainSendFailure(0, { error: "NVIDIA returned 401. Unauthorized." });
    expect(rejectedProviderKey.code).toBe("provider_key");
    expect(explainSendFailure(0, { error: "fetch failed" }).code).toBe("network");
    const exhausted = explainSendFailure(0, { error: "KibotAI tried these providers: nvidia (key or permission rejected); groq (rate limited)." });
    expect(exhausted.code).toBe("providers_exhausted");
    expect(exhausted.detail).toContain("nvidia");
    const prisma = explainSendFailure(500, { error: "Unknown argument `quote`. Invalid prisma.message.create() invocation {\"raw\":true}" });
    expect(prisma.title).toBe("The message could not be saved");
    expect(prisma.code).toBe("server");
    expect(prisma.settings).toBe(false);
    expect(prisma.detail).not.toMatch(/prisma|quote/);
  });
});
