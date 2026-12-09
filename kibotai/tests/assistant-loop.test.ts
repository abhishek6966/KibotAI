import { mkdir, mkdtemp, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { DEFAULT_BUDGETS, resolveBudgets } from "@/lib/agents/budgets";
import { applyCheckpoint, controlRun, freshRun, resumePoint } from "@/lib/agents/checkpoint";
import { conflicts, resolveConflict, reviewOutputs, waves } from "@/lib/agents/parallel";
import { runVerificationGate, verifyAgainstGoal } from "@/lib/agents/verify-gate";
import { dedupeMemories, extractMemories, localVector, recallScoped, sameMemory, tfidfScores } from "@/lib/agents/memory-rank";
import { needsApproval, readableText, runCode, toolRisk, workspacePath } from "@/lib/agents/tools/registry";
import { completionNote, dueRoutines, enqueueRoutine, workerTick } from "@/lib/agents/durable-queue";
import { appendStream, applyVoice, memoriesFromTranscript, spokenProgress } from "@/lib/agents/voice-transcript";
import { initialVoiceState } from "@/lib/agents/voice-machine";
import { probeProvider } from "@/lib/providers/connection-test";

describe("budgets, checkpoints, and the queue", () => {
  it("uses the larger defaults and still accepts a smaller override", () => {
    expect(DEFAULT_BUDGETS).toMatchObject({ steps: 30, planSteps: 12, toolCalls: 150 });
    expect(resolveBudgets({ steps: 4 }).steps).toBe(4);
    expect(resolveBudgets({ toolCalls: 5000 }).toolCalls).toBe(1000);
  });

  it("resumes after a crash from the last completed step and honors pause and cancel", () => {
    let run = freshRun("r1", "Write the brief", "t0");
    run = applyCheckpoint(run, { step: 3, completed: ["a", "b", "c"], scratchpad: "notes" }, "t1");
    expect(resumePoint(run)).toMatchObject({ continue: true, fromStep: 3 });
    run = controlRun(run, "pause", "t2");
    expect(resumePoint(run).continue).toBe(false);
    run = controlRun(run, "resume", "t3");
    expect(run.status).toBe("running");
    expect(controlRun(run, "cancel").status).toBe("cancelled");
  });

  it("queues a due routine without duplicating a live job", () => {
    const due = dueRoutines([
      { id: "mon", cron: "0 9 * * 1", enabled: true, nextRunAt: "2026-01-01T00:00:00.000Z", prompt: "Check the inbox", agentId: "a" },
      { id: "off", cron: "0 9 * * 1", enabled: false, nextRunAt: "2026-01-01T00:00:00.000Z", prompt: "no", agentId: "a" },
    ], new Date("2026-02-01T00:00:00.000Z"));
    expect(due.map((row) => row.id)).toEqual(["mon"]);
    const once = enqueueRoutine([], due[0]);
    const twice = enqueueRoutine(once, due[0]);
    expect(twice).toHaveLength(1);
    const tick = workerTick(twice, "worker-1", 0);
    expect(tick.claimed?.state).toBe("running");
    expect(completionNote("Done", "Brief is ready").href).toBe("/agents/activity");
  });
});

describe("tools, verification, and memory", () => {
  it("keeps file paths inside the workspace and refuses hosted shell exec", async () => {
    const root = await mkdtemp(path.join(tmpdir(), "kibotai-ws-"));
    const file = workspacePath(root, "notes/a.txt");
    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(file, "linen");
    expect(await readFile(workspacePath(root, "notes/a.txt"), "utf8")).toBe("linen");
    expect(() => workspacePath(root, "../secret")).toThrow(/outside/);
    expect(toolRisk("http")).toBe("high");
    expect(needsApproval("file_write", { file_write: "allow" })).toBe("allow");
    expect(needsApproval("http")).toBe("ask");
    const hosted = await runCode("return 2 + 2;", { hosted: true, timeoutMs: 500 });
    expect(hosted).toMatchObject({ ok: true, text: "4", mode: "vm" });
    const page = readableText("<html><title>Harbor</title><script>nope()</script><body><p>Washed linen.</p></body></html>");
    expect(page.title).toBe("Harbor");
    expect(page.text).toContain("Washed linen");
    expect(page.text).not.toContain("nope");
  });

  it("fails a done claim without evidence, then asks after the retry budget", async () => {
    const bad = verifyAgainstGoal({
      goal: "Check the page",
      text: "I ran the tests and cited https://example.com/report.",
      tools: [],
      fetchedUrls: [],
      expect: "markdown",
    });
    expect(bad.ok).toBe(false);
    expect(bad.question).toMatch(/code tool/);
    const gated = await runVerificationGate({
      goal: "Check the page",
      text: "I ran the tests.",
      tools: [],
      fetchedUrls: [],
      retries: 1,
      revise: async () => "I ran the tests.",
    });
    expect(gated.status).toBe("needs-input");
    expect(gated.critiques.length).toBe(2);
  });

  it("extracts, dedupes, and recalls agent memory without a provider", () => {
    const drafts = extractMemories("We decided to ship the linen line. I prefer short sentences. We decided to ship the linen line.");
    expect(drafts.map((item) => item.kind).sort()).toEqual(["decision", "preference"]);
    expect(dedupeMemories([...drafts, drafts[0]])).toHaveLength(drafts.length);
    expect(sameMemory("ship the linen line", "ship the linen line")).toBe(true);
    const scores = tfidfScores("linen", [
      { id: "a", text: "linen sheets on the shelf" },
      { id: "b", text: "a note about taxes" },
    ]);
    expect(scores[0].id).toBe("a");
    const ranked = recallScoped([
      { id: "own", text: "linen preference", scope: "agent", agentId: "ada" },
      { id: "other", text: "linen preference", scope: "agent", agentId: "juniper" },
      { id: "team", text: "team linen decision", scope: "team", agentId: "juniper" },
    ], "linen", "ada");
    expect(ranked.map((row) => row.id)).not.toContain("other");
    expect(localVector("linen")).toHaveLength(32);
  });
});

describe("parallel work and voice", () => {
  it("runs independent steps in one wave and flags a conflict", () => {
    const groups = waves([
      { id: "a", dependsOn: [] },
      { id: "b", dependsOn: [] },
      { id: "c", dependsOn: ["a", "b"] },
    ]);
    expect(groups[0]?.sort()).toEqual(["a", "b"]);
    expect(groups[1]).toEqual(["c"]);
    const reviews = reviewOutputs("harbor report", [
      { agent: "Ada", text: "The harbor report should increase berth time." },
      { agent: "Juniper", text: "The harbor report should decrease berth time." },
    ]);
    expect(reviews.every((row) => row.issues.length === 0)).toBe(true);
    const found = conflicts([
      { agent: "Ada", text: "Increase capacity." },
      { agent: "Juniper", text: "Decrease capacity." },
    ]);
    expect(found[0]?.note).toMatch(/increase/);
    expect(resolveConflict(found[0].note)).toMatch(/Hold both/);
  });

  it("interrupts speech, streams tokens, and saves the call", () => {
    const speaking = applyVoice({ ...initialVoiceState(), phase: "speaking" }, { type: "speech-start" });
    expect(speaking.interrupt).toBe(true);
    expect(speaking.state.phase).toBe("listening");
    expect(appendStream("The ", "brief")).toBe("The brief");
    expect(spokenProgress("search", "Reading the result")).toMatch(/search/);
    const memories = memoriesFromTranscript([{ role: "user", text: "I prefer the short brief." }, { role: "agent", text: "Noted." }]);
    expect(memories[0]?.kind).toBe("preference");
  });
});

describe("provider probes", () => {
  it("reports a missing key and a live-looking success without calling the network", async () => {
    expect(await probeProvider({ kind: "llm", endpoint: "https://example.test/chat" })).toMatchObject({ ok: false });
    const ok = await probeProvider({
      kind: "embeddings",
      endpoint: "https://example.test/emb",
      key: "test-key",
      fetchImpl: async () => new Response("{}", { status: 200 }),
    });
    expect(ok).toMatchObject({ ok: true, kind: "embeddings" });
    const denied = await probeProvider({
      kind: "tts",
      endpoint: "https://example.test/tts",
      key: "test-key",
      fetchImpl: async () => new Response("no", { status: 401 }),
    });
    expect(denied.ok).toBe(false);
    expect(denied.detail).toMatch(/401/);
  });
});
