import { describe, expect, it } from "vitest";
import { parseToolCall, runAgentTurn, splitTasks } from "@/lib/agents/runtime";
import { runCoordinatedTurn } from "@/lib/agents/orchestrator";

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

  it("feeds multiple tool results back and replans after a tool failure", async () => {
    let searchCalls = 0;
    const result = await runAgentTurn({
      agent: { id: "a", name: "Scout", instructions: "Research", tools: ["search"], memories: [] },
      siblings: [],
      history: [],
      userText: "Find two useful facts",
      complete: async (messages) => {
        const last = messages.at(-1)?.content ?? "";
        if (last.startsWith("Find two")) return "PLAN: search for evidence\nTOOL: search | initial search";
        if (last.includes("Tool search returned")) {
          if (searchCalls === 1) return "TOOL: search | alternate search";
          return "The alternate search worked.";
        }
        return "The alternate search worked.";
      },
      tools: {
        search: async () => {
          searchCalls += 1;
          if (searchCalls === 1) throw new Error("temporary search failure");
          return "Evidence from the alternate query.";
        },
      },
    });

    expect(searchCalls).toBe(2);
    expect(result.text).toContain("alternate search worked");
    expect(result.trace.map((item) => item.status)).toEqual(["error", "done"]);
  });

  it("stops repeated tool calls at the bounded action limit", async () => {
    let searchCalls = 0;
    const result = await runAgentTurn({
      agent: { id: "a", name: "Scout", instructions: "Research", tools: ["search"], memories: [] },
      siblings: [],
      history: [],
      userText: "Find the result",
      maxActions: 3,
      complete: async (messages) => {
        const last = messages.at(-1)?.content ?? "";
        if (last.includes("3-action limit")) return "I could not finish within the action limit.";
        return "PLAN: search\nTOOL: search | same query";
      },
      tools: { search: async () => { searchCalls += 1; return "No new result."; } },
    });

    expect(searchCalls).toBe(2);
    expect(result.trace.at(-1)?.status).toBe("error");
    expect(result.notes).toContain("step-limit");
  });

  it("uses the history tool instead of asking the user for saved chat counts", async () => {
    let query = "";
    const result = await runAgentTurn({
      agent: { id: "ada", name: "Ada", instructions: "Help the user", tools: ["history"], memories: [] },
      siblings: [],
      history: [],
      userText: "How many chats have we done all time?",
      complete: async (messages) => {
        const last = messages.at(-1)?.content ?? "";
        if (last.startsWith("How many chats")) return "PLAN: check saved conversation counts\nTOOL: history | How many chats have we done all time?";
        if (last.includes("Tool history returned")) return "There are 12 saved chat threads.";
        return "There are 12 saved chat threads.";
      },
      tools: {
        history: async (request) => {
          query = request;
          return "Chat threads: 12. Agent threads: 2. Total conversation threads: 14.";
        },
      },
    });

    expect(parseToolCall("TOOL: history | count my chats")).toEqual({ tool: "history", query: "count my chats" });
    expect(query).toContain("How many chats");
    expect(result.text).toContain("12 saved chat threads");
  });

  it("coordinates specialist work, verifies it, retries once, and synthesizes a trace", async () => {
    const progress: string[] = [];
    let searchCalls = 0;
    let verificationCalls = 0;
    let planAnnouncedBeforeSearch = false;
    const result = await runCoordinatedTurn({
      lead: { id: "lead", name: "Lead", instructions: "Coordinate analysis", tools: ["delegate"], memories: [] },
      specialists: [{ id: "scout", name: "Scout", instructions: "Find evidence", tools: ["search"], memories: [] }],
      history: [{ role: "user", content: "Earlier project context" }],
      userText: "Research and explain the topic",
      complete: async (messages) => {
        const system = messages[0]?.content ?? "";
        const last = messages.at(-1)?.content ?? "";
        if (system.includes("Supervisor role")) {
          return JSON.stringify({ objective: "Explain the topic", needsResearch: true, needsAnalysis: true, rationale: "Evidence and synthesis are needed." });
        }
        if (system.includes("Planner role")) {
          return JSON.stringify({ steps: [
            { id: "sources", role: "researcher", task: "Find reliable evidence", delegateTo: "Scout" },
            { id: "analysis", role: "analyst_coder", task: "Explain the evidence", delegateTo: null },
          ] });
        }
        if (system.includes("Verifier/Critic role")) {
          verificationCalls += 1;
          return JSON.stringify(verificationCalls === 1
            ? { verified: false, issues: ["The explanation needs a caveat."], retryStepId: "analysis" }
            : { verified: true, issues: [], retryStepId: null });
        }
        if (system.includes("Synthesizer role")) return "Verified synthesis with the caveat addressed.";
        if (system.includes("ROLE: Researcher")) {
          if (last.includes("Tool search returned")) return "Two relevant findings from the search.";
          return "PLAN: gather evidence\nTOOL: search | topic";
        }
        if (system.includes("ROLE: Analyst/Coder")) return "The evidence supports this explanation, with the requested caveat.";
        return "Unexpected model stage.";
      },
      tools: { search: async () => { searchCalls += 1; return "Two relevant sources."; } },
      onProgress: (item) => {
        progress.push(item.role);
        if (item.role === "Planner" && item.state === "done" && searchCalls === 0) planAnnouncedBeforeSearch = true;
      },
    });

    expect(result.text).toContain("Verified synthesis");
    expect(result.verification.verified).toBe(true);
    expect(verificationCalls).toBe(2);
    expect(searchCalls).toBe(1);
    expect(planAnnouncedBeforeSearch).toBe(true);
    expect(result.delegations[0]?.to).toBe("Scout");
    expect(result.trace.some((entry) => entry.role === "Verifier/Critic")).toBe(true);
    expect(progress).toContain("Synthesizer");
    expect(progress).toContain("Researcher");
    expect(progress).toContain("Analyst/Coder");
  });

  it("runs explicitly selected collaborators serially and hands each result to the next", async () => {
    const progress: string[] = [];
    const teamMessages: { from: string; to: string; kind: string; text: string }[] = [];
    let juniperInput = "";
    const result = await runCoordinatedTurn({
      lead: { id: "lead", name: "Lead", instructions: "Coordinate the work", tools: ["delegate"], memories: [] },
      specialists: [
        { id: "scout", name: "Scout", instructions: "Research the topic", tools: ["search"], memories: [] },
        { id: "juniper", name: "Juniper", instructions: "Review and improve the result", tools: [], memories: [] },
      ],
      history: [],
      userText: "Prepare a reviewed result",
      collaboratorsSelected: true,
      complete: async (messages) => {
        const system = messages[0]?.content ?? "";
        const prompt = messages.at(-1)?.content ?? "";
        if (system.includes("Supervisor role")) {
          return JSON.stringify({ objective: "Prepare a reviewed result", needsResearch: false, needsAnalysis: true, rationale: "The team can work in a sequence." });
        }
        if (system.includes("Planner role")) {
          return JSON.stringify({ steps: [{ id: "lead-work", role: "analyst_coder", task: "Prepare the initial result", delegateTo: null }] });
        }
        if (system.includes("Verifier/Critic role")) {
          return JSON.stringify({ verified: true, issues: [], retryStepId: null });
        }
        if (system.includes("Synthesizer role")) return "The reviewed result is complete.";
        if (system.includes("You are Juniper,")) juniperInput = prompt;
        const name = system.match(/^You are ([^,]+)/m)?.[1] ?? "Agent";
        progress.push(`${name}:${prompt.includes("Work only on this assigned slice") ? "working" : "other"}`);
        return `${name} completed its assigned work.`;
      },
      onProgress: (item) => {
        if (item.state === "working" || item.state === "done") progress.push(`${item.text.includes("is working") ? "start" : "end"}:${item.text}`);
      },
      onTeamMessage: (message) => {
        teamMessages.push(message);
      },
    });

    expect(result.text).toBe("The reviewed result is complete.");
    expect(juniperInput).toContain("Scout completed collaborator-1");
    expect(juniperInput).toContain("Scout completed its assigned work.");
    expect(teamMessages.map((message) => message.kind)).toEqual(["handoff", "result", "handoff", "result"]);
    const firstSpecialistDone = progress.findIndex((item) => item.includes("Scout finished the assigned slice."));
    const secondSpecialistStart = progress.findIndex((item) => item.includes("Juniper is working on:"));
    expect(firstSpecialistDone).toBeGreaterThanOrEqual(0);
    expect(secondSpecialistStart).toBeGreaterThan(firstSpecialistDone);
  });
});
