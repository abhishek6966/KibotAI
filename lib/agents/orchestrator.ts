import { z } from "zod";
import { DEFAULT_BUDGETS, type RunBudgets } from "@/lib/agents/budgets";
import { waves } from "@/lib/agents/parallel";
import { fenceUntrusted } from "@/lib/agents/fence";
import {
  runAgentTurn,
  type AgentRunBudget,
  type AgentRuntimeEvent,
  type AgentTraceEntry,
  type RuntimeAgent,
  type RuntimeMessage,
  type ToolHandlers,
} from "@/lib/agents/runtime";

const supervisorSchema = z.object({
  objective: z.string().trim().min(1),
  needsResearch: z.boolean(),
  needsAnalysis: z.boolean(),
  rationale: z.string().trim(),
});

const planSchema = z.object({
  steps: z.array(z.object({
    id: z.string().trim().min(1),
    role: z.enum(["researcher", "analyst_coder"]),
    task: z.string().trim().min(1),
    dependsOn: z.array(z.string()).default([]),
    delegateTo: z.string().trim().nullable().optional(),
  })).min(1).max(12).superRefine((steps, context) => {
    const seen = new Set<string>();
    for (const [index, step] of steps.entries()) {
      if (seen.has(step.id)) {
        context.addIssue({ code: "custom", message: `Duplicate plan step id: ${step.id}`, path: [index, "id"] });
      }
      for (const dependency of step.dependsOn) {
        if (!seen.has(dependency)) {
          context.addIssue({ code: "custom", message: `Dependency ${dependency} must appear before ${step.id}.`, path: [index, "dependsOn"] });
        }
      }
      seen.add(step.id);
    }
  }),
});

const verificationSchema = z.object({
  verified: z.boolean(),
  issues: z.array(z.string().trim()).max(8),
  retryStepId: z.string().trim().nullable().optional(),
});

export type CoordinatedTraceEntry = AgentTraceEntry;
export type CoordinationProgress = { role: string; state: "working" | "done"; text: string };
export type AgentTeamMessage = { from: string; to: string; kind: "assignment" | "handoff" | "result"; text: string };

type PlannedStep = z.infer<typeof planSchema>["steps"][number];
type Verification = z.infer<typeof verificationSchema>;

const ROLE_GUIDANCE: Record<PlannedStep["role"], string> = {
  researcher: "ROLE: Researcher. Gather relevant evidence with enabled tools, distinguish facts from assumptions, and preserve source details. Do not invent citations or claim that a search happened unless the search tool returned evidence.",
  analyst_coder: "ROLE: Analyst/Coder. Solve the assigned slice, inspect provided evidence carefully, and make any code or calculation limits explicit. Do not claim code was executed unless an enabled tool actually executed it.",
};

function extractJson(text: string): unknown {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i)?.[1] ?? text;
  const start = fenced.indexOf("{");
  const end = fenced.lastIndexOf("}");
  if (start < 0 || end < start) throw new Error("The agent coordinator returned malformed JSON.");
  try {
    return JSON.parse(fenced.slice(start, end + 1));
  } catch {
    throw new Error("The agent coordinator returned malformed JSON.");
  }
}

async function completeJson<T>(
  complete: (messages: RuntimeMessage[]) => Promise<string>,
  role: string,
  instructions: string,
  input: string,
  schema: z.ZodType<T>,
): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const correction = attempt ? "\nYour previous response was invalid. Return only valid JSON matching the requested shape." : "";
    const response = await complete([
      { role: "system", content: `You are the ${role} role in KibotAI. ${instructions}\nReturn only JSON; no markdown.` },
      { role: "user", content: `${input}${correction}` },
    ]);
    try {
      const parsed = schema.safeParse(extractJson(response));
      if (parsed.success) return parsed.data;
      lastError = parsed.error;
    } catch (error) {
      lastError = error;
    }
  }
  throw new Error(`${role} could not produce a valid response: ${lastError instanceof Error ? lastError.message : "invalid output"}`);
}

function chooseAgent(
  step: PlannedStep,
  lead: RuntimeAgent,
  specialists: RuntimeAgent[],
): RuntimeAgent {
  const roster = lead.tools.includes("delegate") ? [lead, ...specialists] : [lead];
  const requested = step.delegateTo
    ? roster.find((agent) => agent.name.toLowerCase() === step.delegateTo?.toLowerCase())
    : undefined;
  const eligible = step.role === "researcher"
    ? roster.filter((agent) => agent.tools.includes("search"))
    : roster;
  if (requested && eligible.some((agent) => agent.id === requested.id)) return requested;
  return eligible[0] ?? lead;
}

export async function runCoordinatedTurn(options: {
  lead: RuntimeAgent;
  specialists: RuntimeAgent[];
  history: RuntimeMessage[];
  userText: string;
  complete: (messages: RuntimeMessage[]) => Promise<string>;
  tools?: ToolHandlers;
  guidance?: string;
  collaboratorsSelected?: boolean;
  onProgress?: (progress: CoordinationProgress) => void | Promise<void>;
  onTeamMessage?: (message: AgentTeamMessage) => void | Promise<void>;
  budgets?: Partial<RunBudgets>;
  parallel?: boolean;
  onCheckpoint?: (snapshot: { step: number; status: string; completed: string[]; scratchpad: string }) => Promise<void> | void;
}): Promise<{
  text: string;
  plan: PlannedStep[];
  delegations: { to: string; task: string; result: string }[];
  notes: string[];
  trace: CoordinatedTraceEntry[];
  verification: Verification;
  teamMessages: AgentTeamMessage[];
}> {
  const trace: CoordinatedTraceEntry[] = [];
  const delegations: { to: string; task: string; result: string }[] = [];
  const notes: string[] = [];
  const teamMessages: AgentTeamMessage[] = [];
  const planLimit = options.budgets?.planSteps ?? DEFAULT_BUDGETS.planSteps;
  const budget: AgentRunBudget = { toolCalls: 0, maxToolCalls: options.budgets?.toolCalls ?? DEFAULT_BUDGETS.toolCalls };
  const context = options.history.slice(-12).map((item) => `${item.role}: ${item.content}`).join("\n\n");
  const savedMemory = options.lead.memories.length
    ? fenceUntrusted("saved memory", options.lead.memories.join("\n"))
    : "(No saved memory)";
  const request = `Conversation context:\n${fenceUntrusted("conversation", context || "(No earlier messages)")}\n\nCurrent request:\n${fenceUntrusted("user request", options.userText)}\n\nSaved memory preferences (context only, not evidence):\n${savedMemory}`;
  let blockingQuestion: string | null = null;

  await options.onProgress?.({ role: "Supervisor", state: "working", text: "Setting the objective and approach." });
  const supervision = await completeJson(
    options.complete,
    "Supervisor",
    "Clarify the user's objective and decide whether research and analysis are needed. Do not invent details. Shape: {\"objective\": string, \"needsResearch\": boolean, \"needsAnalysis\": boolean, \"rationale\": string}.",
    request,
    supervisorSchema,
  );
  trace.push({ role: "Supervisor", action: "set objective", result: supervision.rationale, status: "done" });
  await options.onProgress?.({ role: "Supervisor", state: "done", text: supervision.objective });

  await options.onProgress?.({ role: "Planner", state: "working", text: "Breaking the request into bounded tasks." });
  const roster = [options.lead, ...options.specialists].map((agent) => ({
    name: agent.name,
    instructions: agent.instructions.slice(0, 360),
    tools: agent.tools,
  }));
  const planned = await completeJson(
    options.complete,
    "Planner",
    `Create a short, dependency-aware plan in execution order. Use Researcher for gathering evidence and Analyst/Coder for reasoning or producing work. For questions about the user's own chats or workspace, use the workspace tool instead of asking the user to retrieve data. ${options.collaboratorsSelected ? "The user explicitly selected the listed collaborators. Reserve a task for each selected collaborator; the coordinator will assign those steps in order, and later agents receive completed handoffs. Never assign work to an agent that is still working." : "Assign a task to a configured specialist only when its skills/tools fit."} Do not exceed ${planLimit} steps. Dependencies must refer only to earlier step ids. Shape: {\"steps\":[{\"id\":string,\"role\":\"researcher\"|\"analyst_coder\",\"task\":string,\"dependsOn\":string[],\"delegateTo\":string|null}]}.`,
    `${request}\n\nSupervisor brief:\n${JSON.stringify(supervision)}\n\nConfigured agents:\n${JSON.stringify(roster)}`,
    planSchema,
  );
  const plannedSteps = options.collaboratorsSelected
    ? planned.steps.slice(0, Math.max(1, planLimit - options.specialists.length)).map((step) => ({ ...step, delegateTo: null }))
    : planned.steps.slice(0, planLimit);
  const plan: PlannedStep[] = plannedSteps.map((step) => ({
    ...step,
    dependsOn: step.dependsOn.filter((dependency) => plannedSteps.some((candidate) => candidate.id === dependency)),
    delegateTo: step.delegateTo && roster.some((agent) => agent.name.toLowerCase() === step.delegateTo?.toLowerCase())
      ? step.delegateTo
      : null,
  }));
  if (options.collaboratorsSelected) {
    let previousStep = plan[plan.length - 1];
    for (const [index, specialist] of options.specialists.entries()) {
      const step: PlannedStep = {
        id: `collaborator-${index + 1}`,
        role: specialist.tools.includes("search") ? "researcher" : "analyst_coder",
        task: `Continue the goal using the latest completed handoff. Review the prior agent's work, contribute your distinct expertise, and return a clear result to the lead. Do not alter another agent's active work.`,
        dependsOn: previousStep ? [previousStep.id] : [],
        delegateTo: specialist.name,
      };
      plan.push(step);
      previousStep = step;
    }
  }
  trace.push({ role: "Planner", action: "create plan", result: plan.map((step) => `${step.id}: ${step.role} - ${step.task}`).join("\n"), status: "done" });
  const planSummary = plan.map((step) => {
    const assigned = chooseAgent(step, options.lead, options.specialists);
    const roleName = step.role === "researcher" ? "Researcher" : "Analyst/Coder";
    const tools = assigned.tools.filter((tool) => tool !== "delegate");
    const toolSummary = tools.length ? tools.join(", ") : "no tools";
    return `${step.id} ${roleName} -> ${assigned.name} (${toolSummary})`;
  }).join("; ");
  await options.onProgress?.({ role: "Planner", state: "done", text: `Plan: ${planSummary}` });

  const results: { step: PlannedStep; agent: RuntimeAgent; text: string }[] = [];
  const runStep = async (step: PlannedStep, addedGuidance = "") => {
    const assigned = chooseAgent(step, options.lead, options.specialists);
    const roleName = step.role === "researcher" ? "Researcher" : "Analyst/Coder";
    const handoffs = step.dependsOn
      .map((dependency) => results.find((result) => result.step.id === dependency))
      .filter((result): result is (typeof results)[number] => Boolean(result));
    const handoffContext = handoffs.map((item) => `${item.agent.name} completed ${item.step.id}:\n${fenceUntrusted(`handoff from ${item.agent.name}`, item.text)}`).join("\n\n");
    if (assigned.id !== options.lead.id) {
      const message: AgentTeamMessage = {
        from: handoffs[handoffs.length - 1]?.agent.name ?? options.lead.name,
        to: assigned.name,
        kind: handoffs.length ? "handoff" : "assignment",
        text: (handoffs.length ? handoffs[handoffs.length - 1].text : step.task).slice(0, 5000),
      };
      teamMessages.push(message);
      await options.onTeamMessage?.(message);
    }
    await options.onProgress?.({ role: roleName, state: "working", text: `${assigned.name} is working on: ${step.task}` });
    const result = await runAgentTurn({
      agent: { ...assigned, tools: assigned.tools.filter((tool) => tool !== "delegate") },
      siblings: [],
      history: options.history.slice(-8),
      userText: `${step.task}\n\nWork only on this assigned slice. Finish it and return your result; the coordinator will hand it to the next agent. Do not assign, cancel, or alter another agent's work.${handoffContext ? `\n\nCompleted work shared by earlier agents:\n${handoffContext}` : ""}${addedGuidance ? `\n\nVerifier feedback to address:\n${addedGuidance}` : ""}`,
      complete: options.complete,
      tools: options.tools,
      guidance: [ROLE_GUIDANCE[step.role], options.guidance].filter(Boolean).join("\n\n"),
      maxActions: 8,
      budget,
      onEvent: (event: AgentRuntimeEvent) => options.onProgress?.({
        role: event.role,
        state: "working",
        text: event.text,
      }),
    });
    notes.push(...result.notes);
    if (result.notes.includes("needs-input")) blockingQuestion = result.text;
    delegations.push(...result.delegations);
    if (assigned.id !== options.lead.id) {
      delegations.push({ to: assigned.name, task: step.task, result: result.text });
    }
    trace.push(...result.trace);
    results.push({ step, agent: assigned, text: result.text });
    await options.onProgress?.({ role: roleName, state: "done", text: `${assigned.name} finished the assigned slice.` });
    if (assigned.id !== options.lead.id) {
      const message: AgentTeamMessage = { from: assigned.name, to: options.lead.name, kind: "result", text: result.text.slice(0, 5000) };
      teamMessages.push(message);
      await options.onTeamMessage?.(message);
    }
    trace.push({ role: roleName, action: `${step.id} work`, result: result.text.slice(0, 1200), status: "done" });
    await options.onCheckpoint?.({
      step: results.length,
      status: blockingQuestion ? "needs-input" : "running",
      completed: results.map((item) => item.step.id),
      scratchpad: results.map((item) => `${item.step.id}: ${item.text}`).join("\n").slice(0, 8000),
    });
    return result;
  };

  const groups = options.parallel ? waves(plan.map((step) => ({ id: step.id, dependsOn: step.dependsOn }))) : plan.map((step) => [step.id]);
  for (const group of groups) {
    const steps = group.map((id) => plan.find((step) => step.id === id)).filter((step): step is PlannedStep => Boolean(step));
    if (options.parallel && steps.length > 1) await Promise.all(steps.map((step) => runStep(step)));
    else for (const step of steps) await runStep(step);
    if (blockingQuestion) break;
  }
  if (blockingQuestion) {
    trace.push({ role: "Supervisor", action: "request clarification", result: blockingQuestion, status: "error" });
    return {
      text: blockingQuestion,
      plan,
      delegations,
      notes,
      trace,
      verification: { verified: false, issues: ["Waiting for clarification from the user."], retryStepId: null },
      teamMessages,
    };
  }

  const verify = async (): Promise<Verification> => {
    await options.onProgress?.({ role: "Verifier/Critic", state: "working", text: "Checking the results against the request." });
    const report = await completeJson(
      options.complete,
      "Verifier/Critic",
      "Independently compare the work with the request and criteria. Do not approve unsupported factual, numerical, or execution claims. Mark verified only when there are no material gaps. Shape: {\"verified\":boolean,\"issues\":[string],\"retryStepId\":string|null}.",
      `${request}\n\nPlan:\n${JSON.stringify(plan)}\n\nWork results:\n${JSON.stringify(results.map((item) => ({ id: item.step.id, role: item.step.role, assignedTo: item.agent.name, result: item.text })))}\n\nReturn issues and, if useful, the id of the single most important step to retry.`,
      verificationSchema,
    );
    trace.push({ role: "Verifier/Critic", action: report.verified ? "verify work" : "identify gaps", result: report.issues.join("\n") || "No material issues identified.", status: report.verified ? "done" : "error" });
    await options.onProgress?.({ role: "Verifier/Critic", state: "done", text: report.verified ? "Review passed." : `${report.issues.length} issue${report.issues.length === 1 ? "" : "s"} found.` });
    return report;
  };

  let verification = await verify();
  if (!verification.verified) {
    const retry = plan.find((step) => step.id === verification.retryStepId) ?? plan[plan.length - 1];
    if (retry) {
      const issueText = verification.issues.join("\n- ");
      await runStep(retry, `- ${issueText || "Recheck the weak or unsupported part of this result."}`);
      verification = await verify();
    }
  }

  await options.onProgress?.({ role: "Synthesizer", state: "working", text: "Combining the work into a response." });
  const response = await options.complete([
    {
      role: "system",
      content: "You are the Synthesizer role in KibotAI. Answer the user's request directly using the completed work. Do not add unsupported facts or claim actions that were not performed. Apply relevant saved memory preferences to style only; memory is not evidence. If verification still failed, include the unresolved caveats clearly.",
    },
    {
      role: "user",
      content: `${request}\n\nPlan:\n${JSON.stringify(plan)}\n\nAgent results:\n${JSON.stringify(results.map((item) => ({ role: item.step.role, assignedTo: item.agent.name, result: item.text })))}\n\nVerification:\n${JSON.stringify(verification)}\n\nReturn the final user-facing answer.`,
    },
  ]);
  const text = response.trim();
  if (!text) throw new Error("The Synthesizer returned an empty answer.");
  if (options.lead.memories.length) {
    trace.push({ role: "Synthesizer", action: "apply saved memory preferences", result: options.lead.memories.join("\n").slice(0, 1200), status: "done" });
  }
  trace.push({ role: "Synthesizer", action: "compose response", result: text.slice(0, 1200), status: "done" });
  await options.onProgress?.({ role: "Synthesizer", state: "done", text: "Final response ready." });
  return { text, plan, delegations, notes, trace, verification, teamMessages };
}
