import { z } from "zod";
import { prisma } from "@/lib/db";
import { fanout } from "@/lib/gateway/fanout";
import { streamTurn } from "@/lib/gateway/stream-turn";
import type { ChatMessage, ClassifiedModel } from "@/lib/providers/types";
import { apiUser, fail, sseStream, unauthorized } from "@/lib/server/http";
import { loadKeys, loadModels, modelByRef, recordUsage } from "@/lib/server/store";
import { rankModels } from "@/lib/providers/assign";
import { estimateTokens, uid } from "@/lib/utils";
import { auditSkills, skillsForRequest } from "@/lib/skills/apply";
import { focusUserContent } from "@/lib/chat/reply";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const schema = z.object({
  conversationId: z.string().optional(),
  content: z.string().trim().min(1).max(20_000),
  modelRefs: z.array(z.string()).min(1).max(5),
  debate: z.boolean().optional(),
  quote: z.string().max(8000).optional(),
});

export async function POST(request: Request) {
  const user = await apiUser();
  if (!user) return unauthorized();
  try {
    const body = schema.parse(await request.json());
    const models = await loadModels(user.id);
    const keys = await loadKeys(user.id);
    const selected: ClassifiedModel[] = [];
    for (const ref of body.modelRefs) {
      const model = await modelByRef(user.id, ref);
      if (model) selected.push(model);
    }
    if (!selected.length) return fail(new Error("Choose at least one model you have a key for."));
    const conversation = body.conversationId
      ? await prisma.conversation.findFirst({ where: { id: body.conversationId, userId: user.id } })
      : await prisma.conversation.create({
          data: {
            userId: user.id,
            title: body.content.slice(0, 72),
            kind: body.debate ? "debate" : "compare",
            mode: "manual",
            modelSet: JSON.stringify(body.modelRefs),
          },
        });
    if (!conversation) return fail(new Error("Conversation not found."), 404);
    const turnId = uid();
    await prisma.message.create({ data: { conversationId: conversation.id, turnId, role: "user", content: body.content, quote: body.quote?.slice(0, 8000) ?? "" } });
    await prisma.conversation.update({
      where: { id: conversation.id },
      data: { activityAt: new Date(), kind: body.debate ? "debate" : "compare", modelSet: JSON.stringify(selected.map((model) => `${model.provider}:${model.modelId}`)) },
    });
    const history = await prisma.message.findMany({ where: { conversationId: conversation.id, role: { in: ["user", "assistant"] } }, orderBy: { createdAt: "asc" }, take: 30 });
    const baseMessages: ChatMessage[] = history.filter((item) => item.turnId !== turnId || item.role === "user").map((item) => ({
      role: item.role === "assistant" ? "assistant" : "user",
      content: item.turnId === turnId && item.role === "user" ? focusUserContent(item.content, body.quote) : item.content,
    }));

    return sseStream(async (send, signal) => {
      const routed = skillsForRequest(request, "compare", body.content);
      void auditSkills(user.id, "compare", routed.skills.map((skill) => skill.id));
      send({ type: "ready", conversationId: conversation.id, debate: Boolean(body.debate), models: selected.map(view) });
      send({ type: "skills", skills: routed.chips });
      if (body.debate) {
        const roles = ["draft", "critique", "rewrite"] as const;
        const drafts: string[] = [];
        for (let index = 0; index < roles.length; index += 1) {
          const model = selected[index] ?? selected[selected.length - 1];
          const phase = roles[index];
          const prompt =
            phase === "draft"
              ? body.content
              : phase === "critique"
                ? `Critique this draft. Be specific.\n\n${drafts[0] ?? ""}`
                : `Rewrite the draft using the critique.\n\nDraft:\n${drafts[0] ?? ""}\n\nCritique:\n${drafts[1] ?? ""}`;
          send({ type: "phase", phase, provider: model.provider, modelId: model.modelId, name: model.displayName });
          let text = "";
          const chain = [model, ...rankModels(models, "chat").filter((item) => item.modelId !== model.modelId)].slice(0, 3);
          for await (const event of streamTurn({ chain, keys, messages: [...baseMessages, { role: "user", content: prompt }], signal })) {
            if (event.type === "delta") {
              text += event.text;
              send({ type: "delta", phase, provider: event.provider, modelId: event.modelId, text: event.text });
            } else if (event.type === "usage") {
              await recordUsage({ userId: user.id, provider: event.provider, modelId: event.modelId, useCase: "chat", promptTokens: event.promptTokens, completionTokens: event.completionTokens });
            } else if (event.type === "fallback") send({ type: "fallback", phase, message: event.message });
          }
          drafts.push(text);
          await prisma.message.create({
            data: { conversationId: conversation.id, turnId, role: "assistant", content: text, provider: model.provider, modelId: model.modelId, status: "complete" },
          });
          send({ type: "model_done", phase, provider: model.provider, modelId: model.modelId });
        }
        send({ type: "done", conversationId: conversation.id });
        return;
      }

      const columns = selected.map((model) => ({ model, text: "" }));
      const workers = columns.map((column) => async function* () {
        const chain = [column.model, ...rankModels(models, "chat").filter((item) => `${item.provider}:${item.modelId}` !== `${column.model.provider}:${column.model.modelId}`)].slice(0, 3);
        for await (const event of streamTurn({ chain, keys, messages: baseMessages, signal })) {
          if (event.type === "delta") column.text += event.text;
          if (event.type === "usage") {
            await recordUsage({ userId: user.id, provider: event.provider, modelId: event.modelId, useCase: "chat", promptTokens: event.promptTokens, completionTokens: event.completionTokens });
          }
          yield { column: `${column.model.provider}:${column.model.modelId}`, event };
        }
      });
      for await (const item of fanout(workers)) {
        const event = item.event;
        if (event.type === "delta") send({ type: "delta", ref: item.column, provider: event.provider, modelId: event.modelId, text: event.text });
        else if (event.type === "fallback") send({ type: "fallback", ref: item.column, message: `${event.from} failed. Trying ${event.to}.` });
        else if (event.type === "done") send({ type: "model_done", ref: item.column, provider: event.provider, modelId: event.modelId });
      }
      for (const column of columns) {
        if (!column.text) continue;
        await prisma.message.create({
          data: {
            conversationId: conversation.id,
            turnId,
            role: "assistant",
            content: column.text,
            provider: column.model.provider,
            modelId: column.model.modelId,
          },
        });
        if (!columns.some((item) => item.text)) {
          /* usage already recorded from provider chunks */
        }
        void estimateTokens(column.text);
      }
      send({ type: "done", conversationId: conversation.id });
    }, request.signal);
  } catch (error) {
    return fail(error);
  }
}

function view(model: ClassifiedModel) {
  return { ref: `${model.provider}:${model.modelId}`, provider: model.provider, modelId: model.modelId, name: model.displayName };
}
