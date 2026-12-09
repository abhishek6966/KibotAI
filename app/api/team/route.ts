import { z } from "zod";
import { prisma } from "@/lib/db";
import { runAgentTurn, splitTasks, stitchResults, type AgentRunBudget, type AgentTool } from "@/lib/agents/runtime";
import { completeChat } from "@/lib/providers/chat";
import { apiUser, fail, sseStream, unauthorized } from "@/lib/server/http";
import { loadKeys, loadModels, recordUsage } from "@/lib/server/store";
import { pickModel } from "@/lib/providers/router";
import { estimateTokens, jsonParse } from "@/lib/utils";
import { safeError } from "@/lib/redact";
import { AgentBusyError, acquireAgentRunLocks, MAX_AGENT_RUN_DURATION_MS, MAX_AGENT_RUN_TOKENS, releaseAgentRunLocks } from "@/lib/agents/locks";

export const dynamic = "force-dynamic";

const schema = z.object({ goal: z.string().trim().min(1).max(4000), agentIds: z.array(z.string()).min(1).max(6) });

export async function POST(request: Request) {
  const user = await apiUser();
  if (!user) return unauthorized();
  try {
    const body = schema.parse(await request.json());
    const agents = await prisma.agent.findMany({ where: { userId: user.id, id: { in: body.agentIds } } });
    if (agents.length < 1) return fail(new Error("Pick at least one agent."));
    const run = await prisma.teamRun.create({ data: { userId: user.id, goal: body.goal, agentIds: JSON.stringify(agents.map((agent) => agent.id)), status: "running" } });
    const models = await loadModels(user.id);
    const keys = await loadKeys(user.id);
    const model = pickModel(models, "agents");
    const key = model ? keys.get(model.provider) : undefined;
    try {
      await acquireAgentRunLocks({ userId: user.id, agentIds: agents.map((agent) => agent.id), runId: run.id });
    } catch (error) {
      if (error instanceof AgentBusyError) {
        await prisma.teamRun.update({ where: { id: run.id }, data: { status: "blocked", result: error.message } });
        return fail(error, 409);
      }
      throw error;
    }
    return sseStream(async (send, signal) => {
      const runController = new AbortController();
      const abortRun = () => runController.abort(signal.reason);
      if (signal.aborted) abortRun();
      else signal.addEventListener("abort", abortRun, { once: true });
      const runStartedAt = Date.now();
      let runTokens = 0;
      const runTimeout = setTimeout(
        () => runController.abort(new Error("Team run reached the 10-minute time limit.")),
        MAX_AGENT_RUN_DURATION_MS,
      );
      const parts: { agentName: string; text: string }[] = [];
      try {
        send({ type: "ready", id: run.id });
        const tasks = splitTasks(body.goal, agents.map((agent) => ({ name: agent.name, instructions: agent.instructions })));
        const budget: AgentRunBudget = { toolCalls: 0, maxToolCalls: 150 };
        for (const task of tasks) {
          if (runController.signal.aborted) throw runController.signal.reason;
          const agent = agents.find((item) => item.name === task.agentName);
          if (!agent) continue;
          send({ type: "agent", agentId: agent.id, name: agent.name, state: "thinking", text: "Reading the goal" });
          let text = `${agent.name} needs a chat model before they can take this on.`;
          if (model && key) {
            send({ type: "agent", agentId: agent.id, name: agent.name, state: "working", text: "Working the part" });
            const memories = await prisma.memory.findMany({ where: { agentId: agent.id }, take: 10, orderBy: { createdAt: "desc" } });
            const result = await runAgentTurn({
              agent: { id: agent.id, name: agent.name, instructions: agent.instructions, tools: jsonParse<AgentTool[]>(agent.tools, []).filter((tool) => tool !== "delegate"), memories: memories.map((item) => item.content) },
              siblings: [],
              history: [],
              userText: task.task,
              complete: async (messages) => {
                if (runController.signal.aborted) throw runController.signal.reason;
                if (Date.now() - runStartedAt >= MAX_AGENT_RUN_DURATION_MS) {
                  const error = new Error("Team run reached the 10-minute time limit.");
                  runController.abort(error);
                  throw error;
                }
                if (runTokens >= MAX_AGENT_RUN_TOKENS) {
                  const error = new Error("Team run reached its 100,000-token budget.");
                  runController.abort(error);
                  throw error;
                }
                send({ type: "agent", agentId: agent.id, name: agent.name, state: "talking", text: "Writing" });
                const completed = await completeChat({ provider: model.provider, modelId: model.modelId, key, messages, signal: runController.signal });
                const promptTokens = completed.promptTokens || estimateTokens(messages.map((item) => item.content).join(" "));
                const completionTokens = completed.completionTokens || estimateTokens(completed.text);
                runTokens += promptTokens + completionTokens;
                await recordUsage({ userId: user.id, provider: model.provider, modelId: model.modelId, useCase: "agents", promptTokens, completionTokens });
                if (runTokens > MAX_AGENT_RUN_TOKENS) {
                  const error = new Error("Team run reached its 100,000-token budget.");
                  runController.abort(error);
                  throw error;
                }
                return completed.text;
              },
              budget,
            });
            text = result.text;
          }
          parts.push({ agentName: agent.name, text });
          send({ type: "agent", agentId: agent.id, name: agent.name, state: "success", text });
        }
        const result = stitchResults(body.goal, parts);
        await prisma.teamRun.update({ where: { id: run.id }, data: { status: "ready", result, feedJson: JSON.stringify(parts) } });
        send({ type: "done", result });
      } catch (error) {
        const detail = safeError(error);
        const partial = stitchResults(body.goal, parts);
        const result = [partial, `Run stopped: ${detail}`].filter(Boolean).join("\n\n");
        await prisma.teamRun.update({
          where: { id: run.id },
          data: { status: runController.signal.aborted ? "paused" : "error", result, feedJson: JSON.stringify(parts) },
        });
        send({ type: "error", message: detail });
      } finally {
        clearTimeout(runTimeout);
        signal.removeEventListener("abort", abortRun);
        await releaseAgentRunLocks(user.id, run.id);
      }
    }, request.signal);
  } catch (error) {
    return fail(error);
  }
}
