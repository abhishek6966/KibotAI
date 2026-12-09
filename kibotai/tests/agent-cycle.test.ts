import { describe, expect, it } from "vitest";
import { runAgentTurn, splitTasks } from "@/lib/agents/runtime";
import { runAgentCycle } from "@/lib/agents/cycle";
import { revokePermission, runIfTerminalAllowed } from "@/lib/agents/permissions";

describe("agent collaboration", () => {
  it("treats the first agent as lead and the rest as specialists", () => {
    const tasks = splitTasks("Write the spring note", [
      { name: "Ada", instructions: "Research" },
      { name: "Juniper", instructions: "Edit" },
    ]);
    expect(tasks[0].role).toBe("lead");
    expect(tasks[1].role).toBe("specialist");
    expect(tasks[1].task).toContain("only your slice");
  });

  it("stops when the agent asks for input instead of calling a tool", async () => {
    const result = await runAgentTurn({
      agent: { id: "a", name: "Ada", instructions: "Research", tools: ["search", "delegate"], memories: [] },
      siblings: [{ id: "b", name: "Juniper", instructions: "Edit", tools: ["document"], memories: [] }],
      history: [],
      userText: "Publish this",
      complete: async () => "PLAN: check the date\nNEEDS INPUT: Which Friday?",
    });
    expect(result.plan).toContain("check the date");
    expect(result.text).toBe("Which Friday?");
    expect(result.notes).toContain("needs-input");
    expect(result.delegations).toHaveLength(0);
  });

  it("quotes a specialist result back to the lead", async () => {
    const calls: string[] = [];
    const result = await runAgentTurn({
      agent: { id: "a", name: "Ada", instructions: "Lead", tools: ["delegate"], memories: [] },
      siblings: [{ id: "b", name: "Juniper", instructions: "Edit", tools: [], memories: [] }],
      history: [],
      userText: "Tighten the headline",
      complete: async (messages) => {
        const last = messages.at(-1)?.content ?? "";
        calls.push(last);
        if (last.includes("specialist task")) return "Shorter: Washed once.";
        if (last.startsWith("Tighten")) return "PLAN: ask Juniper\nDELEGATE: Juniper | cut the headline";
        return "Use: Washed once.";
      },
    });
    expect(result.delegations[0]?.to).toBe("Juniper");
    expect(result.delegations[0]?.result).toContain("Washed once");
    expect(calls.some((item) => item.includes("Quoted result"))).toBe(true);
  });

  it("stops the loop at the step cap and does not treat a bare done as verified", async () => {
    let calls = 0;
    const capped = await runAgentCycle({
      agent: { id: "a", name: "Ada", instructions: "Lead", tools: ["search"], memories: [] },
      siblings: [],
      history: [],
      userText: "Search the harbor",
      cap: 2,
      complete: async () => {
        calls += 1;
        return "TOOL: search | harbor";
      },
      tools: { search: async () => "notes" },
    });
    expect(capped.notes).toContain("step-cap");
    expect(calls).toBeGreaterThan(0);
    expect(calls).toBeLessThanOrEqual(40);

    const unverified = await runAgentCycle({
      agent: { id: "a", name: "Ada", instructions: "Lead", tools: [], memories: [] },
      siblings: [],
      history: [],
      userText: "Send it",
      complete: async (messages) => (messages.at(-1)?.content?.includes("completion") ? "Still open." : "Done. I sent it."),
    });
    expect(unverified.verified).toBe(false);
    expect(unverified.text.toLowerCase()).toMatch(/not verified|still open/);
  });

  it("keeps a revoked permission on one agent and skips exec", () => {
    const ada = revokePermission("{}", "terminal");
    const juniper = "{}";
    expect(ada).toContain("deny");
    expect(juniper).not.toContain("terminal");
    let ran = false;
    expect(runIfTerminalAllowed("deny", () => { ran = true; })).toBe("denied");
    expect(ran).toBe(false);
  });
});
