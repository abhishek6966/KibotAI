import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { type AgentTool, type RuntimeAgent } from "@/lib/agents/runtime";
import { runCoordinatedTurn } from "@/lib/agents/orchestrator";
import { webSearch } from "@/lib/providers/search";
import { completeChat } from "@/lib/providers/chat";
import { completeTurn } from "@/lib/gateway/complete-turn";
import { draftDocument } from "@/lib/docs/export";
import { designDeckLocal } from "@/lib/slides/engine/local";
import { generateDeckWithModel } from "@/lib/slides/engine/pipeline";
import { siteName } from "@/lib/sites/generate";
import { apiUser, fail, sseStream, unauthorized } from "@/lib/server/http";
import { loadKeys, loadModels, modelByRef, recordUsage } from "@/lib/server/store";
import { fallbackModels, pickModel } from "@/lib/providers/router";
import { estimateTokens, jsonParse, uid } from "@/lib/utils";
import { auditSkills, skillsForRequest } from "@/lib/skills/apply";
import { focusUserContent } from "@/lib/chat/reply";
import { explainSendFailure } from "@/lib/agents/send-error";
import { permissionMap } from "@/lib/agents/permissions";
import { extractConversationSearchTerm, formatConversationCounts, isConversationCountQuery } from "@/lib/agents/history";
import { executeWorkspaceAction, searchWorkspace, workspaceActionDescription, workspaceActionSchema } from "@/lib/agents/workspace";
import { safeError } from "@/lib/redact";
import { AgentBusyError, acquireAgentRunLocks, MAX_AGENT_RUN_DURATION_MS, MAX_AGENT_RUN_TOKENS, releaseAgentRunLocks } from "@/lib/agents/locks";

export const dynamic = "force-dynamic";

const schema = z.object({
  content: z.string().trim().min(1).max(8000),
  conversationId: z.string().optional(),
  quote: z.string().max(8000).optional(),
  collaboratorIds: z.array(z.string().min(1).max(80)).max(8).optional(),
});

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const user = await apiUser();
  if (!user) return unauthorized();
  try {
    const { id } = await context.params;
    const agent = await prisma.agent.findFirst({ where: { id, userId: user.id } });
    if (!agent) return fail(new Error("Agent not found."), 404);
    const body = schema.parse(await request.json());
    const conversation = body.conversationId
      ? await prisma.conversation.findFirst({ where: { id: body.conversationId, userId: user.id, agentId: id } })
      : await prisma.conversation.create({ data: { userId: user.id, agentId: id, title: body.content.slice(0, 72), kind: "agent", mode: agent.modelRef } });
    if (!conversation) return fail(new Error("Conversation not found."), 404);
    const turnId = uid();
    const userMessage = await prisma.message.create({ data: { conversationId: conversation.id, turnId, role: "user", content: body.content, quote: body.quote?.slice(0, 8000) ?? "" } });
    const history = await prisma.message.findMany({ where: { conversationId: conversation.id }, orderBy: { createdAt: "asc" }, take: 30 });
    const siblings = await prisma.agent.findMany({ where: { userId: user.id, id: { not: id } } });
    const collaboratorIds = [...new Set(body.collaboratorIds ?? [])];
    const collaboratorsSelected = body.collaboratorIds !== undefined;
    if (collaboratorIds.includes(id)) return fail(new Error("Choose other agents as collaborators."), 400);
    const selectedSiblings = collaboratorsSelected
      ? siblings.filter((item) => collaboratorIds.includes(item.id))
      : siblings;
    if (selectedSiblings.length !== collaboratorIds.length) return fail(new Error("One or more selected collaborators are unavailable."), 400);
    const leadTools = [...new Set<AgentTool>([...jsonParse<AgentTool[]>(agent.tools, []), "history", "workspace", "manage"])];
    const leadPermissions = permissionMap(agent.permissionsJson, leadTools);
    if (collaboratorIds.length && leadPermissions.delegate === "deny") {
      return fail(new Error("This agent's collaboration permission is revoked."), 403);
    }
    const memories = await prisma.memory.findMany({ where: { agentId: id }, orderBy: { createdAt: "desc" }, take: 20 });
    const models = await loadModels(user.id);
    const keys = await loadKeys(user.id);
    const preferred = agent.modelRef !== "auto" ? await modelByRef(user.id, agent.modelRef) : null;
    const model = preferred ?? pickModel(models, "agents");
    const chain = model ? fallbackModels(models, model, "agents") : [];
    try {
      await acquireAgentRunLocks({
        userId: user.id,
        agentIds: [
          id,
          ...(collaboratorsSelected
            ? selectedSiblings
            : leadTools.includes("delegate") && leadPermissions.delegate === "allow" ? siblings : []
          ).map((item) => item.id),
        ],
        runId: turnId,
      });
    } catch (error) {
      if (error instanceof AgentBusyError) return fail(error, 409);
      throw error;
    }

    return sseStream(async (send, signal) => {
      try {
      const routed = skillsForRequest(request, "agents", body.content);
      void auditSkills(user.id, "agents", routed.skills.map((skill) => skill.id));
      send({ type: "ready", conversationId: conversation.id, state: "thinking" });
      send({ type: "skills", skills: routed.chips });
      if (!model || !chain.some((candidate) => Boolean(keys.get(candidate.provider)))) {
        const named = preferred?.provider || model?.provider;
        const text = named ? `No API key set for ${named} — open Settings` : "No API key set — open Settings";
        send({ type: "error", message: text });
        const assistantMessage = await prisma.message.create({ data: { conversationId: conversation.id, turnId, role: "assistant", content: text } });
        send({ type: "delta", text });
        send({ type: "done", conversationId: conversation.id, userMessageId: userMessage.id, assistantMessageId: assistantMessage.id });
        return;
      }
      let usedModel = model;
      send({ type: "state", state: "working" });
      const runtimeLead = {
        id: agent.id,
        name: agent.name,
        instructions: agent.instructions,
        tools: leadTools.filter((tool) => leadPermissions[tool] === "allow"
          || (tool === "manage" && leadPermissions.manage !== "deny")
          || (tool === "delegate" && collaboratorIds.length > 0 && leadPermissions.delegate !== "deny")),
        memories: memories.map((item) => item.content),
        permissions: leadPermissions,
      };
      const runtimeSpecialists = await Promise.all(
        selectedSiblings.map(async (item) => {
          const rows = await prisma.memory.findMany({ where: { agentId: item.id }, take: 8, orderBy: { createdAt: "desc" } });
          const tools = [...new Set<AgentTool>([...jsonParse<AgentTool[]>(item.tools, []), "history", "workspace", "manage"])];
          const permissions = permissionMap(item.permissionsJson, tools);
          return {
            id: item.id,
            name: item.name,
            instructions: item.instructions,
            tools: tools.filter((tool) => permissions[tool] === "allow"
              || (tool === "manage" && permissions.manage !== "deny")),
            memories: rows.map((row) => row.content),
            permissions,
          };
        }),
      );
      const runController = new AbortController();
      const abortRun = () => runController.abort(signal.reason);
      if (signal.aborted) abortRun();
      else signal.addEventListener("abort", abortRun, { once: true });
      const runStartedAt = Date.now();
      let runTokens = 0;
      const runTimeout = setTimeout(() => runController.abort(new Error("Agent run reached its 10-minute time limit.")), MAX_AGENT_RUN_DURATION_MS);
      const requestWorkspaceAction = async (action: z.infer<typeof workspaceActionSchema>, actingAgent: RuntimeAgent) => {
        const description = workspaceActionDescription(action);
        const isDelete = action.action.startsWith("delete_");
        const managePermission = actingAgent.permissions?.manage ?? "ask";
        const deletePermission = actingAgent.permissions?.delete ?? "ask";
        if (managePermission === "deny" || (isDelete && deletePermission === "deny")) {
          return "This action is blocked by the user's current permissions. No changes were made.";
        }
        if (managePermission === "allow" && (!isDelete || deletePermission === "allow")) {
          const result = await executeWorkspaceAction(user.id, actingAgent.id, action);
          try {
            await prisma.agentAudit.create({
              data: { userId: user.id, agentName: actingAgent.name, action: "workspace mutation", decision: "allow", detail: description },
            });
            return result;
          } catch (error) {
            return `${result} Warning: the audit entry could not be saved (${safeError(error)}).`;
          }
        }

        const approval = await prisma.agentApproval.create({
          data: {
            userId: user.id,
            agentId: actingAgent.id,
            conversationId: conversation.id,
            runId: turnId,
            actionJson: JSON.stringify(action),
            description,
          },
        });
        send({
          type: "approval-required",
          approvalId: approval.id,
          agentId: actingAgent.id,
          agentName: actingAgent.name,
          description,
        });

        const deadline = Date.now() + Math.min(5 * 60_000, MAX_AGENT_RUN_DURATION_MS);
        while (Date.now() < deadline && !runController.signal.aborted) {
          const resolved = await prisma.agentApproval.findFirst({ where: { id: approval.id, userId: user.id } });
          if (!resolved) throw new Error("The requested action approval disappeared.");
          if (resolved.status === "approved") return resolved.result;
          if (resolved.status === "denied") return "The user denied this action. No changes were made.";
          if (resolved.status === "error") return `The approved action failed: ${resolved.result}`;
          if (resolved.status === "expired") return "The approval expired. No changes were made.";
          await new Promise((resolve) => setTimeout(resolve, 600));
        }
        if (runController.signal.aborted) return "The run stopped while waiting for approval. The pending action was not executed.";
        await prisma.agentApproval.updateMany({
          where: { id: approval.id, status: "pending" },
          data: { status: "expired", result: "Approval timed out.", resolvedAt: new Date() },
        });
        return "The approval timed out. No changes were made.";
      };
      let result: Awaited<ReturnType<typeof runCoordinatedTurn>>;
      try {
      result = await runCoordinatedTurn({
        lead: runtimeLead,
        specialists: runtimeSpecialists,
        history: history.slice(0, -1).map((item) => ({ role: item.role === "assistant" ? "assistant" as const : "user" as const, content: item.content })),
        userText: focusUserContent(body.content, body.quote),
        guidance: routed.guidance,
        collaboratorsSelected,
        parallel: true,
        onCheckpoint: async (snapshot) => {
          await prisma.agentRun.upsert({
            where: { id: turnId },
            update: { step: snapshot.step, status: snapshot.status, stateJson: JSON.stringify(snapshot) },
            create: {
              id: turnId,
              userId: user.id,
              agentId: id,
              goal: body.content.slice(0, 240),
              status: snapshot.status,
              step: snapshot.step,
              stateJson: JSON.stringify(snapshot),
            },
          });
        },
        onTeamMessage: async (message) => {
          const saved = await prisma.agentMessage.create({
            data: {
              userId: user.id,
              fromName: message.from,
              toName: message.to,
              kind: message.kind,
              body: message.text,
              runId: turnId,
            },
          });
          send({
            type: "agent-message",
            id: saved.id,
            from: message.from,
            to: message.to,
            kind: message.kind,
            text: message.text,
          });
        },
        onProgress: async (progress) => {
          send({ type: "agent-progress", ...progress });
          if (progress.role === "Planner" && progress.state === "done") {
            const text = `On it. ${progress.text}`;
            const acknowledgement = await prisma.message.create({
              data: {
                conversationId: conversation.id,
                turnId,
                role: "assistant",
                content: text,
                attachmentsJson: JSON.stringify({ kind: "acknowledgement" }),
              },
            });
            send({ type: "ack", messageId: acknowledgement.id, text });
          }
        },
        complete: async (messages) => {
          if (runController.signal.aborted) throw new Error("Agent run stopped or reached its time limit.");
          if (Date.now() - runStartedAt >= MAX_AGENT_RUN_DURATION_MS) {
            runController.abort(new Error("Agent run reached its 10-minute time limit."));
            throw new Error("Agent run reached its 10-minute time limit.");
          }
          if (runTokens >= MAX_AGENT_RUN_TOKENS) throw new Error("Agent run reached its 100,000-token budget.");
          send({ type: "state", state: "talking" });
          const completed = await completeTurn({
            chain,
            keys,
            messages,
            complete: async (candidate, key, completionMessages) => {
              const answer = await completeChat({ provider: candidate.provider, modelId: candidate.modelId, key, messages: completionMessages, signal: runController.signal });
              usedModel = candidate;
              const promptTokens = answer.promptTokens || estimateTokens(completionMessages.map((item) => item.content).join(" "));
              const completionTokens = answer.completionTokens || estimateTokens(answer.text);
              runTokens += promptTokens + completionTokens;
              await recordUsage({
                userId: user.id,
                provider: candidate.provider,
                modelId: candidate.modelId,
                useCase: "agents",
                promptTokens,
                completionTokens,
              });
              if (runTokens > MAX_AGENT_RUN_TOKENS) {
                runController.abort(new Error("Agent run reached its 100,000-token budget."));
                throw new Error("Agent run reached its 100,000-token budget.");
              }
              return answer;
            },
          });
          return completed.text;
        },
        tools: {
          search: (query) => webSearch({ query, keys, models }),
          workspace: (query) => searchWorkspace(user.id, query),
          history: async (query) => {
            if (isConversationCountQuery(query)) {
              const [chats, agentThreads, total] = await Promise.all([
                prisma.conversation.count({ where: { userId: user.id, kind: "chat" } }),
                prisma.conversation.count({ where: { userId: user.id, kind: "agent" } }),
                prisma.conversation.count({ where: { userId: user.id } }),
              ]);
              return formatConversationCounts({ chats, agentThreads, total });
            }

            const term = extractConversationSearchTerm(query);
            const where = term
              ? { userId: user.id, OR: [{ title: term }, { title: { contains: term } }, { summary: { contains: term } }] }
              : { userId: user.id };
            const matches = await prisma.conversation.findMany({
              where,
              select: { id: true, title: true, kind: true, summary: true, activityAt: true },
              orderBy: { activityAt: "desc" },
              take: 10,
            });
            matches.sort((left, right) => {
              const exactMatch = Number(right.title.toLowerCase() === term) - Number(left.title.toLowerCase() === term);
              const chatFirst = Number(left.kind !== "chat") - Number(right.kind !== "chat");
              return exactMatch || chatFirst || right.activityAt.getTime() - left.activityAt.getTime();
            });
            const selected = matches[0];
            if (!selected) return `I couldn't find a saved conversation matching "${term ?? "recent chat"}".`;

            const rows = await prisma.message.findMany({
              where: { conversationId: selected.id },
              select: { role: true, content: true, createdAt: true },
              orderBy: { createdAt: "desc" },
              take: 81,
            });
            const transcript = rows.slice(0, 80).reverse().map((row) => `${row.role === "assistant" ? "Assistant" : "User"}: ${row.content}`).join("\n");
            const olderHistoryNote = rows.length > 80 ? "\n[Only the latest 80 saved messages were loaded.]" : "";
            const otherMatches = matches.length > 1
              ? `\nOther similar titles: ${matches.slice(1, 5).map((item) => `${item.title} (${item.kind})`).join(", ")}.`
              : "";
            const result = [
              `Saved conversation: "${selected.title}" (${selected.kind}), updated ${selected.activityAt.toISOString()}.`,
              selected.summary ? `Saved summary:\n${selected.summary}` : "",
              "Transcript:",
              transcript || "(No saved messages.)",
              olderHistoryNote,
              otherMatches,
            ].filter(Boolean).join("\n\n");
            return result.length > 8000 ? `${result.slice(0, 8000)}\n[Conversation history truncated.]` : result;
          },
          manage: async (command, actingAgent) => {
            let action: z.infer<typeof workspaceActionSchema>;
            try {
              action = workspaceActionSchema.parse(JSON.parse(command));
            } catch (error) {
              return `Action rejected: ${safeError(error)}. No changes were made.`;
            }
            return requestWorkspaceAction(action, actingAgent);
          },
          document: async (prompt, actingAgent) => {
            const draft = draftDocument(prompt);
            return requestWorkspaceAction({ action: "create_document", title: draft.title, prompt, markdown: draft.markdown }, actingAgent);
          },
          image: async () => "Image generation is available from Image Studio when an image model is connected.",
          slides: async (prompt, actingAgent) => {
            const key = keys.get(usedModel.provider);
            const designed = key
              ? await generateDeckWithModel({
                prompt,
                count: 9,
                model: usedModel,
                key,
                signal,
                recordUsage: (usage) => recordUsage({ userId: user.id, useCase: "slides", ...usage }),
              })
              : designDeckLocal({ prompt, count: 9 });
            return requestWorkspaceAction({ action: "create_deck", title: designed.title, prompt, designed }, actingAgent);
          },
          website: async (prompt, actingAgent) => {
            const name = siteName(prompt);
            return requestWorkspaceAction({ action: "create_website", name, brief: prompt }, actingAgent);
          },
        },
      });
      } finally {
        clearTimeout(runTimeout);
        signal.removeEventListener("abort", abortRun);
      }
      for (const delegation of result.delegations) send({ type: "delegation", ...delegation });
      send({ type: "trace", trace: result.trace, verification: result.verification, plan: result.plan });
      const remember = body.content.match(/remember that\s+(.+)/i);
      if (remember) await prisma.memory.create({ data: { agentId: id, content: remember[1].trim() } });
      const assistantMessage = await prisma.message.create({
        data: {
          conversationId: conversation.id,
          turnId,
          role: "assistant",
          content: result.text,
          provider: usedModel.provider,
          modelId: usedModel.modelId,
          attachmentsJson: JSON.stringify({
            plan: result.plan,
            trace: result.trace,
            verification: result.verification,
            delegations: result.delegations,
            notes: result.notes,
            teamMessages: result.teamMessages,
          }),
        },
      });
      await prisma.conversation.update({ where: { id: conversation.id }, data: { activityAt: new Date() } });
      send({ type: "state", state: "success" });
      send({ type: "delta", text: result.text });
      send({ type: "done", conversationId: conversation.id, userMessageId: userMessage.id, assistantMessageId: assistantMessage.id });
      } finally {
        await releaseAgentRunLocks(user.id, turnId);
      }
    }, request.signal);
  } catch (error) {
    const card = explainSendFailure(500, { error: error instanceof Error ? error.message : "" });
    return NextResponse.json({ error: card.title, title: card.title, detail: card.detail, code: card.code }, { status: 500 });
  }
}
