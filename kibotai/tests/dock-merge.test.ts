import { describe, expect, it } from "vitest";
import { blankThread, reactInThread, setPaused, threadFor, withThread } from "@/lib/agents/dock-state";
import { mergeTurns } from "@/lib/agents/dock-merge";
import { explainSendFailure } from "@/lib/agents/send-error";

describe("per-agent dock threads", () => {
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

  it("does not copy turns onto another agent id", () => {
    const ada = [{ id: "a1", role: "user" as const, content: "only ada" }];
    const juniper = [{ id: "j1", role: "assistant" as const, content: "only juniper" }];
    expect(mergeTurns("ada", ada, juniper, "juniper").map((turn) => turn.content)).toEqual(["only ada"]);
    const merged = mergeTurns("ada", ada, [{ id: "a1", role: "user", content: "only ada", reactions: ["👍"] }], "ada");
    expect(merged).toHaveLength(1);
    expect(merged[0]?.reactions).toEqual(["👍"]);
  });
});

describe("agent send failures", () => {
  it("names a missing key, a rejected Gemini key, and hides raw database text", () => {
    expect(explainSendFailure(400, { code: "no_model" }).title).toBe("No working model key");
    expect(explainSendFailure(401, { error: "Gemini rejected the key" }).title).toBe("Gemini rejected the key");
    const prisma = explainSendFailure(500, { error: "Unknown argument `quote`. Invalid prisma.message.create() invocation {\"raw\":true}" });
    expect(prisma.title).toBe("The message could not be saved");
    expect(prisma.detail).not.toMatch(/prisma|quote/);
  });
});
