import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { apiUser, unauthorized } from "@/lib/server/http";
import { jsonParse } from "@/lib/utils";
import type { AgentTraceEntry } from "@/lib/agents/runtime";
import { MAX_AGENT_RUN_DURATION_MS } from "@/lib/agents/locks";

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const user = await apiUser();
  if (!user) return unauthorized();
  const { id } = await context.params;
  const agent = await prisma.agent.findFirst({ where: { id, userId: user.id } });
  if (!agent) return NextResponse.json({ error: "Agent not found." }, { status: 404 });
  const [conversation, runLock] = await Promise.all([
    prisma.conversation.findFirst({
      where: { userId: user.id, agentId: id, kind: "agent" },
      orderBy: { activityAt: "desc" },
      include: { messages: { orderBy: { createdAt: "desc" }, take: 40 } },
    }),
    prisma.agentRunLock.findFirst({
      where: {
        userId: user.id,
        agentId: id,
        createdAt: { gte: new Date(Date.now() - MAX_AGENT_RUN_DURATION_MS) },
      },
      select: { agentId: true },
    }),
  ]);
  const messages = [...(conversation?.messages ?? [])].reverse();
  const runIds = [...new Set(messages.map((message) => message.turnId).filter((turnId): turnId is string => Boolean(turnId)))];
  const teamMessages = runIds.length
    ? await prisma.agentMessage.findMany({
      where: { userId: user.id, runId: { in: runIds } },
      select: { runId: true, fromName: true, toName: true, kind: true, body: true },
      orderBy: { createdAt: "asc" },
    })
    : [];
  const pendingApprovals = conversation
    ? await prisma.agentApproval.findMany({
      where: { userId: user.id, conversationId: conversation.id, status: { in: ["pending", "executing"] } },
      select: { id: true, agentId: true, runId: true, description: true, status: true, agent: { select: { name: true } } },
      orderBy: { createdAt: "asc" },
    })
    : [];
  const messagesByRun = new Map<string, typeof teamMessages>();
  for (const message of teamMessages) {
    messagesByRun.set(message.runId, [...(messagesByRun.get(message.runId) ?? []), message]);
  }
  const lastMessageByRun = new Map<string, string>();
  for (const message of messages) {
    if (message.turnId) lastMessageByRun.set(message.turnId, message.id);
  }
  return NextResponse.json({
    conversationId: conversation?.id ?? null,
    working: Boolean(runLock),
    pendingApprovals: pendingApprovals.map((approval) => ({
      id: approval.id,
      agentId: approval.agentId,
      agentName: approval.agent.name,
      runId: approval.runId,
      description: approval.description,
      status: approval.status,
    })),
    messages: messages.map((message) => {
      const metadata = jsonParse<{ trace?: AgentTraceEntry[]; verification?: { verified?: boolean } }>(message.attachmentsJson, {});
      return {
        id: message.id,
        role: message.role === "assistant" ? "assistant" as const : "user" as const,
        content: message.content,
        quote: message.quote || undefined,
        replyToId: message.replyToId,
        reactions: jsonParse<string[]>(message.reactions, []),
        trace: metadata.trace,
        verified: metadata.verification?.verified,
        teamMessages: message.turnId && lastMessageByRun.get(message.turnId) === message.id
          ? (messagesByRun.get(message.turnId) ?? []).map((item) => ({
            from: item.fromName,
            to: item.toName,
            kind: item.kind,
            text: item.body,
          }))
          : undefined,
      };
    }),
  });
}
