import { prisma } from "@/lib/db";
import { nextRun } from "@/lib/cron";
import { isCronTrigger } from "@/lib/agents/triggers";
import { runAgentTurn, type AgentRunBudget, type AgentTool, type RuntimeMessage } from "@/lib/agents/runtime";
import { estimateTokens, jsonParse } from "@/lib/utils";
import { completeChat } from "@/lib/providers/chat";
import { loadKeys, loadModels, modelByRef } from "@/lib/server/store";
import { pickModel } from "@/lib/providers/router";
import type { MascotConfig } from "@/lib/mascot";
import { safeError } from "@/lib/redact";
import { AgentBusyError, acquireAgentRunLocks, MAX_AGENT_RUN_DURATION_MS, MAX_AGENT_RUN_TOKENS, releaseAgentRunLocks } from "@/lib/agents/locks";

let running = false;

export function startWorker() {
  if (process.env.NEXT_PHASE === "phase-production-build") return;
  if (process.env.npm_lifecycle_event === "build") return;
  const globalState = globalThis as { __kibotaiWorker?: boolean };
  if (globalState.__kibotaiWorker) return;
  globalState.__kibotaiWorker = true;
  setInterval(() => {
    void tick();
  }, 30_000);
  setTimeout(() => {
    void tick();
  }, 4_000);
}

export async function tick(now = new Date()) {
  if (running) return;
  running = true;
  try {
    const due = await prisma.routine.findMany({
      where: { enabled: true, OR: [{ nextRunAt: null }, { nextRunAt: { lte: now } }] },
      include: { agent: true },
      take: 5,
    });
    for (const routine of due) {
      try {
        await runRoutine(routine.id);
      } catch (error) {
        console.error(`Routine ${routine.id} failed: ${safeError(error)}`);
      }
    }
  } finally {
    running = false;
  }
}

async function runRoutine(id: string) {
  const routine = await prisma.routine.findUnique({ where: { id }, include: { agent: true } });
  if (!routine || !routine.enabled) return;
  if (!isCronTrigger(routine.trigger)) return;
  const siblings = await prisma.agent.findMany({ where: { userId: routine.userId, id: { not: routine.agentId } } });
  const models = await loadModels(routine.userId);
  const keys = await loadKeys(routine.userId);
  const memories = await prisma.memory.findMany({ where: { agentId: routine.agentId }, orderBy: { createdAt: "desc" }, take: 20 });
  const preferred = routine.agent.modelRef === "auto" ? null : await modelByRef(routine.userId, routine.agent.modelRef);
  const model = preferred ?? pickModel(models, "agents");
  const conversation = await prisma.conversation.create({
    data: {
      userId: routine.userId,
      title: routine.prompt.slice(0, 72),
      kind: "agent",
      agentId: routine.agentId,
      mode: routine.agent.modelRef,
    },
  });
  await prisma.message.create({
    data: { conversationId: conversation.id, role: "user", content: routine.prompt, turnId: conversation.id },
  });
  let answer = "Add an API key before this routine can run.";
  const key = model ? keys.get(model.provider) : undefined;
  if (model && key) {
    let lockAcquired = false;
    const runController = new AbortController();
    const runStartedAt = Date.now();
    let runTokens = 0;
    const budget: AgentRunBudget = { toolCalls: 0, maxToolCalls: 40 };
    const runTimeout = setTimeout(
      () => runController.abort(new Error("Routine reached the 10-minute time limit.")),
      MAX_AGENT_RUN_DURATION_MS,
    );
    try {
      try {
        await acquireAgentRunLocks({
          userId: routine.userId,
          agentIds: [routine.agentId, ...siblings.map((agent) => agent.id)],
          runId: conversation.id,
        });
        lockAcquired = true;
      } catch (error) {
        if (!(error instanceof AgentBusyError)) throw error;
        answer = "Routine run deferred because one of its agents is already working on another task.";
      }
      if (lockAcquired) {
        const result = await runAgentTurn({
          agent: {
            id: routine.agent.id,
            name: routine.agent.name,
            instructions: routine.agent.instructions,
            tools: jsonParse<AgentTool[]>(routine.agent.tools, []),
            memories: memories.map((item) => item.content),
          },
          siblings: siblings.map((agent) => ({
            id: agent.id,
            name: agent.name,
            instructions: agent.instructions,
            tools: jsonParse<AgentTool[]>(agent.tools, []),
            memories: [],
          })),
          history: [] as RuntimeMessage[],
          userText: routine.prompt,
          budget,
          complete: async (messages) => {
            if (runController.signal.aborted) throw runController.signal.reason;
            if (Date.now() - runStartedAt >= MAX_AGENT_RUN_DURATION_MS) {
              const error = new Error("Routine reached the 10-minute time limit.");
              runController.abort(error);
              throw error;
            }
            if (runTokens >= MAX_AGENT_RUN_TOKENS) {
              const error = new Error("Routine reached its 100,000-token budget.");
              runController.abort(error);
              throw error;
            }
            const completed = await completeChat({
              provider: model.provider,
              modelId: model.modelId,
              key,
              messages,
              signal: runController.signal,
            });
            runTokens += (completed.promptTokens || estimateTokens(messages.map((item) => item.content).join(" ")))
              + (completed.completionTokens || estimateTokens(completed.text));
            if (runTokens > MAX_AGENT_RUN_TOKENS) {
              const error = new Error("Routine reached its 100,000-token budget.");
              runController.abort(error);
              throw error;
            }
            return completed.text;
          },
        });
        answer = result.text;
      }
    } catch (error) {
      if (!runController.signal.aborted) throw error;
      answer = safeError(runController.signal.reason ?? error);
    } finally {
      clearTimeout(runTimeout);
      if (lockAcquired) await releaseAgentRunLocks(routine.userId, conversation.id);
    }
  }
  await prisma.message.create({
    data: {
      conversationId: conversation.id,
      role: "assistant",
      content: answer,
      modelId: model?.modelId,
      provider: model?.provider,
      turnId: conversation.id,
    },
  });
  const upcoming = nextRun(routine.cron, new Date());
  await prisma.routine.update({ where: { id }, data: { lastRunAt: new Date(), nextRunAt: upcoming } });
  void (routine.agent.mascot as unknown as MascotConfig);
}
