import { z } from "zod";
import type { Message } from "@prisma/client";
import { prisma } from "@/lib/db";
import { PROVIDERS } from "@/lib/providers/catalog";
import { generateImage } from "@/lib/providers/images";
import { classifyIntent, imageModelCandidates, imagePromptForCorrection } from "@/lib/providers/router";
import { ProviderError, type ChatMessage, type ClassifiedModel, type ProviderId } from "@/lib/providers/types";
import { streamTurn } from "@/lib/gateway/stream-turn";
import { apiUser, fail, sseStream, unauthorized } from "@/lib/server/http";
import { chooseModel, extForMime, loadKeys, loadModels, recordUsage, removeMedia, saveMedia } from "@/lib/server/store";
import { estimateTokens, uid } from "@/lib/utils";
import { brand } from "@/lib/brand";
import { contextualize, rememberExchange } from "@/lib/server/memory";
import { auditSkills, skillsForRequest } from "@/lib/skills/apply";
import { parseSkillPrefs } from "@/lib/skills/router";
import { FILE_TOOL_INSTRUCTION, refersToEarlier, requestedFile, resolveChatFile } from "@/lib/chat/files";
import { generatedImageName } from "@/lib/chat/image-file";
import { buildChatFile } from "@/lib/chat/build-file";
import { focusUserContent } from "@/lib/chat/reply";
import { imageFallbackDecision, IMAGE_CONFIRMATION_STATUS, pendingImagePrompt } from "@/lib/chat/image-fallback";
import { createPythonImage } from "@/lib/server/python-image";
import { designDeckLocal, isNewDeckRequest } from "@/lib/slides/engine/local";
import { generateDeckWithModel } from "@/lib/slides/engine/pipeline";
import { persistDesignedDeck } from "@/lib/slides/engine/storage";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const schema = z.object({
  conversationId: z.string().optional(),
  editMessageId: z.string().max(80).optional(),
  content: z.string().trim().min(1).max(20_000),
  modelRef: z.string().max(200).optional(),
  replyToId: z.string().max(80).optional(),
  quote: z.string().max(8000).optional(),
  attachments: z
    .array(z.object({ name: z.string().max(120), mime: z.string().max(80), data: z.string().max(8_000_000) }))
    .max(4)
    .optional(),
});

function imageFailureReason(error: unknown) {
  if (error instanceof ProviderError) {
    const message = error.message.toLowerCase();
    if (error.status === 401 || error.status === 403 || /api key not valid|invalid api key|unauthorized/i.test(message)) return "key or permission rejected";
    if (error.status === 429) return "rate limited";
    if (error.status === 0) return "unreachable";
    if (error.status >= 500) return `temporarily unavailable (HTTP ${error.status})`;
    return `HTTP ${error.status}`;
  }
  if (error instanceof Error && /network|could not reach|failed to fetch|fetch failed|ECONN|ENOTFOUND|ETIMEDOUT/i.test(error.message)) return "unreachable";
  return "request failed";
}

async function persistChatImage(input: {
  userId: string;
  conversationId: string;
  turnId: string;
  prompt: string;
  bytes: Buffer;
  mime: string;
  provider: string;
  modelId: string;
  content: string;
}) {
  const mediaId = uid();
  const relative = await saveMedia(input.userId, mediaId, extForMime(input.mime), input.bytes);
  const name = generatedImageName(input.prompt, input.mime);
  const href = `/api/media/${mediaId}`;
  try {
    const item = await prisma.libraryItem.create({
      data: {
        userId: input.userId,
        kind: "image",
        title: input.prompt.slice(0, 80),
        href: `/images/${mediaId}`,
        preview: href,
        refId: mediaId,
        metaJson: JSON.stringify({ path: relative, mime: input.mime, model: input.modelId }),
      },
    });
    const assistant = await prisma.message.create({
      data: {
        conversationId: input.conversationId,
        turnId: input.turnId,
        role: "assistant",
        content: input.content,
        provider: input.provider,
        modelId: input.modelId,
        attachmentsJson: JSON.stringify([{ id: item.id, mime: input.mime, preview: item.preview, name, href }]),
      },
    });
    return { item, assistant, name, href, mime: input.mime };
  } catch (error) {
    await removeMedia(relative);
    throw error;
  }
}

export async function POST(request: Request) {
  const user = await apiUser();
  if (!user) return unauthorized();
  try {
    const body = schema.parse(await request.json());
    const attachments: { id: string; name: string; mime: string; path: string }[] = [];
    const images: { mime: string; data: string }[] = [];
    for (const file of body.attachments ?? []) {
      const data = file.data.replace(/^data:[^;]+;base64,/, "");
      const bytes = Buffer.from(data, "base64");
      const id = uid();
      const relative = await saveMedia(user.id, id, extForMime(file.mime), bytes);
      attachments.push({ id, name: file.name, mime: file.mime, path: relative });
      if (file.mime.startsWith("image/")) images.push({ mime: file.mime, data });
    }
    const conversation = body.conversationId
      ? await prisma.conversation.findFirst({ where: { id: body.conversationId, userId: user.id } })
      : await prisma.conversation.create({
          data: {
            userId: user.id,
            title: body.content.slice(0, 72),
            kind: "chat",
            mode: body.modelRef && body.modelRef !== "auto" ? "manual" : "auto",
            modelSet: JSON.stringify(body.modelRef ? [body.modelRef] : []),
          },
        });
    if (!conversation) return fail(new Error("Conversation not found."), 404);
    if (body.editMessageId && !body.conversationId) return fail(new Error("A conversation is required to edit a message."));
    let conversationTitle = conversation.title;
    let turnId: string;
    let quote: string;
    let userRow: Message;
    if (body.editMessageId) {
      const conversationMessages = await prisma.message.findMany({
        where: { conversationId: conversation.id },
        orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      });
      const editIndex = conversationMessages.findIndex((message) => message.id === body.editMessageId);
      const editedMessage = conversationMessages[editIndex];
      if (!editedMessage || editedMessage.role !== "user") return fail(new Error("User message not found."), 404);
      if (editIndex === 0) conversationTitle = body.content.slice(0, 72);
      turnId = editedMessage.turnId ?? uid();
      quote = editedMessage.quote;
      const laterMessageIds = conversationMessages.slice(editIndex + 1).map((message) => message.id);
      userRow = await prisma.$transaction(async (tx) => {
        if (laterMessageIds.length) {
          await tx.message.deleteMany({ where: { id: { in: laterMessageIds } } });
        }
        const updated = await tx.message.update({
          where: { id: editedMessage.id },
          data: {
            content: body.content,
            turnId,
            status: "complete",
            attachmentsJson: body.attachments !== undefined ? JSON.stringify(attachments) : editedMessage.attachmentsJson,
          },
        });
        await tx.conversation.update({
          where: { id: conversation.id },
          data: { title: conversationTitle, activityAt: new Date(), summary: "", summaryCount: 0 },
        });
        return updated;
      });
    } else {
      turnId = uid();
      const replyTarget = body.replyToId
        ? await prisma.message.findFirst({ where: { id: body.replyToId, conversationId: conversation.id } })
        : null;
      quote = (body.quote?.trim() || replyTarget?.content || "").slice(0, 8000);
      userRow = await prisma.message.create({
        data: {
          conversationId: conversation.id,
          turnId,
          role: "user",
          content: body.content,
          attachmentsJson: JSON.stringify(attachments),
          replyToId: replyTarget?.id,
          quote,
        },
      });
      await prisma.conversation.update({ where: { id: conversation.id }, data: { activityAt: new Date() } });
    }
    const prior = await prisma.message.findMany({
      where: { conversationId: conversation.id },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    });
    prior.reverse();
    const previousAssistant = await prisma.message.findFirst({
      where: { conversationId: conversation.id, role: "assistant" },
      orderBy: { createdAt: "desc" },
    });
    const messages: ChatMessage[] = prior.map((message) => ({
      role: message.role === "assistant" ? "assistant" : "user",
      content: message.id === userRow.id ? focusUserContent(message.content, quote) : message.content,
    }));
    if (images.length) messages[messages.length - 1] = { ...messages[messages.length - 1], images };

    return sseStream(async (send, signal) => {
      send({ type: "ready", conversationId: conversation.id, title: conversationTitle });
      try {
      const requestedImage = previousAssistant ? pendingImagePrompt(previousAssistant) : null;
      if (requestedImage && previousAssistant) {
        const decision = imageFallbackDecision(body.content);
        if (decision === "no") {
          await prisma.message.update({ where: { id: previousAssistant.id }, data: { status: "cancelled" } });
          const text = "Okay, I won't create a code-drawn image.";
          const assistant = await prisma.message.create({ data: { conversationId: conversation.id, turnId, role: "assistant", content: text } });
          send({ type: "delta", text });
          send({ type: "done", conversationId: conversation.id, userMessageId: userRow.id, assistantMessageId: assistant.id });
          return;
        }
        if (decision !== "yes") {
          const text = "Would you like me to create the simple Python-drawn image? Reply yes or no.";
          const assistant = await prisma.message.create({
            data: {
              conversationId: conversation.id,
              turnId,
              role: "assistant",
              content: text,
              status: IMAGE_CONFIRMATION_STATUS,
              attachmentsJson: previousAssistant.attachmentsJson,
            },
          });
          send({ type: "delta", text });
          send({ type: "done", conversationId: conversation.id, userMessageId: userRow.id, assistantMessageId: assistant.id });
          return;
        }

        await prisma.message.update({ where: { id: previousAssistant.id }, data: { status: "generating" } });
        send({ type: "status", message: "Drawing a simple illustration with Python…" });
        let bytes: Buffer;
        try {
          bytes = await createPythonImage(requestedImage, signal);
        } catch (error) {
          await prisma.message.update({ where: { id: previousAssistant.id }, data: { status: IMAGE_CONFIRMATION_STATUS } });
          if (signal.aborted) throw error;
          const reason = error instanceof Error ? error.message : "The drawing script failed.";
          const text = `I couldn't create the Python-drawn image: ${reason} Reply yes if you'd like to try again.`;
          const assistant = await prisma.message.create({
            data: {
              conversationId: conversation.id,
              turnId,
              role: "assistant",
              content: text,
              status: IMAGE_CONFIRMATION_STATUS,
              attachmentsJson: previousAssistant.attachmentsJson,
            },
          });
          send({ type: "delta", text });
          send({ type: "done", conversationId: conversation.id, userMessageId: userRow.id, assistantMessageId: assistant.id });
          return;
        }

        const mediaId = uid();
        let relative: string | null = null;
        let item: { id: string; preview: string | null; title: string };
        let assistant: { id: string };
        const name = generatedImageName(requestedImage, "image/png");
        const href = `/api/media/${mediaId}`;
        const text = "Here's a simple Python-drawn PNG illustration based on your request.";
        try {
          relative = await saveMedia(user.id, mediaId, extForMime("image/png"), bytes);
          ({ item, assistant } = await prisma.$transaction(async (tx) => {
            const createdItem = await tx.libraryItem.create({
              data: {
                userId: user.id,
                kind: "image",
                title: requestedImage.slice(0, 80),
                href: `/images/${mediaId}`,
                preview: `/api/media/${mediaId}`,
                refId: mediaId,
                metaJson: JSON.stringify({ path: relative, mime: "image/png", model: "python-drawn" }),
              },
            });
            const createdAssistant = await tx.message.create({
              data: {
                conversationId: conversation.id,
                turnId,
                role: "assistant",
                content: text,
                provider: "python",
                modelId: "procedural-illustration",
                attachmentsJson: JSON.stringify([{ id: createdItem.id, mime: "image/png", preview: createdItem.preview, name, href }]),
              },
            });
            await tx.message.update({ where: { id: previousAssistant.id }, data: { status: "complete" } });
            await tx.conversation.update({ where: { id: conversation.id }, data: { activityAt: new Date() } });
            return { item: createdItem, assistant: createdAssistant };
          }));
        } catch (error) {
          if (relative) await removeMedia(relative);
          await prisma.message.update({ where: { id: previousAssistant.id }, data: { status: IMAGE_CONFIRMATION_STATUS } });
          throw error;
        }
        send({ type: "image", url: item.preview, title: item.title, mime: "image/png", name, href });
        send({ type: "delta", text });
        send({ type: "done", conversationId: conversation.id, userMessageId: userRow.id, assistantMessageId: assistant.id });
        return;
      }

      const previousUserPrompt = [...prior].reverse().find((message) => message.id !== userRow.id && message.role === "user")?.content;
      const correctedImagePrompt = imagePromptForCorrection(body.content, previousUserPrompt);
      const retriesPreviousImage = correctedImagePrompt !== null;
      const imagePrompt = correctedImagePrompt ?? body.content;
      const intent = retriesPreviousImage ? "images" : classifyIntent(body.content, images.map((image) => ({ mime: image.mime })));
      const models = await loadModels(user.id);
      const keys = await loadKeys(user.id);

      if (intent === "images") {
        const imageCandidates = imageModelCandidates(models, new Set(keys.keys()));
        if (!imageCandidates.length) {
          if (images.length) {
            const text = "No image model is available to edit the attached image. Add a key that can draw, then try again.";
            const assistant = await prisma.message.create({
              data: { conversationId: conversation.id, turnId, role: "assistant", content: text, status: "complete" },
            });
            send({ type: "delta", text });
            send({ type: "done", conversationId: conversation.id, userMessageId: userRow.id, assistantMessageId: assistant.id });
            return;
          }
          send({ type: "status", message: "No image model is connected. Drawing a simple PNG locally…" });
          try {
            const bytes = await createPythonImage(imagePrompt, signal);
            const text = retriesPreviousImage
              ? "I retried your previous image request and created a real PNG locally. It is stylized, not photorealistic."
              : "No image model is connected, so I created a simple PNG locally. It is stylized, not photorealistic.";
            const result = await persistChatImage({
              userId: user.id,
              conversationId: conversation.id,
              turnId,
              prompt: imagePrompt,
              bytes,
              mime: "image/png",
              provider: "python",
              modelId: "procedural-illustration",
              content: text,
            });
            send({ type: "image", url: result.item.preview, title: result.item.title, mime: result.mime, name: result.name, href: result.href });
            send({ type: "delta", text });
            send({ type: "done", conversationId: conversation.id, userMessageId: userRow.id, assistantMessageId: result.assistant.id });
          } catch (error) {
            if (signal.aborted) throw error;
            send({
              type: "error",
              code: "image_local_fallback_failed",
              title: "Couldn't create the PNG",
              detail: "No image model is connected and local drawing failed. Check that Python 3 is available, then retry.",
            });
          }
          return;
        }
        const failures: string[] = [];
        let file: Awaited<ReturnType<typeof generateImage>> | null = null;
        let model: ClassifiedModel | null = null;
        let lastFailedModel: ClassifiedModel | null = null;
        const blockedImageProviders = new Set<ProviderId>();
        for (const candidate of imageCandidates) {
          if (blockedImageProviders.has(candidate.provider)) continue;
          const key = keys.get(candidate.provider);
          if (!key) continue;
          if (lastFailedModel) {
            const message = lastFailedModel.provider === candidate.provider
              ? `${lastFailedModel.modelId} failed. Trying ${candidate.modelId}.`
              : `${PROVIDERS[lastFailedModel.provider].label} failed. Trying ${PROVIDERS[candidate.provider].label}.`;
            send({ type: "fallback", message });
          }
          send({ type: "status", message: `Drawing with ${candidate.modelId}…` });
          try {
            file = await generateImage({ provider: candidate.provider, modelId: candidate.modelId, key, prompt: imagePrompt, signal });
            model = candidate;
            break;
          } catch (error) {
            if (signal.aborted) throw error;
            failures.push(`${PROVIDERS[candidate.provider].label} / ${candidate.modelId} (${imageFailureReason(error)})`);
            lastFailedModel = candidate;
            if (error instanceof ProviderError && (error.status === 401 || error.status === 429)) {
              blockedImageProviders.add(candidate.provider);
            }
          }
        }
        if (!file || !model) {
          const imageProviders = new Set(models.filter((candidate) => candidate.capabilities.includes("image")).map((candidate) => candidate.provider));
          const chatOnlyProviders = [...new Set(
            models
              .filter((candidate) => keys.has(candidate.provider) && candidate.capabilities.includes("chat") && !imageProviders.has(candidate.provider))
              .map((candidate) => candidate.provider),
          )].map((provider) => PROVIDERS[provider].label);
          const details = [
            failures.length ? `Tried: ${failures.join("; ")}.` : "",
            chatOnlyProviders.length ? `${chatOnlyProviders.join(" and ")} models here support chat, not image generation.` : "",
          ].filter(Boolean).join(" ");
          if (!images.length) {
            send({ type: "status", message: "The image model failed. Drawing a simple PNG locally…" });
            try {
              const bytes = await createPythonImage(imagePrompt, signal);
              const text = retriesPreviousImage
                ? `I retried your previous image request${failures.length ? ` after the image model failed (${failures.join("; ")})` : ""} and created a real PNG locally. It is stylized, not photorealistic.`
                : `The image model failed${failures.length ? ` (${failures.join("; ")})` : ""}. I created a simple local PNG instead; it is stylized, not photorealistic.`;
              const result = await persistChatImage({
                userId: user.id,
                conversationId: conversation.id,
                turnId,
                prompt: imagePrompt,
                bytes,
                mime: "image/png",
                provider: "python",
                modelId: "procedural-illustration",
                content: text,
              });
              send({ type: "image", url: result.item.preview, title: result.item.title, mime: result.mime, name: result.name, href: result.href });
              send({ type: "delta", text });
              send({ type: "done", conversationId: conversation.id, userMessageId: userRow.id, assistantMessageId: result.assistant.id });
              return;
            } catch (error) {
              if (signal.aborted) throw error;
            }
          }
          send({
            type: "error",
            code: "image_fallback_exhausted",
            title: "No connected image provider could create this image",
            detail: `${details} ${images.length ? "Image editing needs a connected image model." : "Local PNG drawing also failed. Check that Python 3 is available, then retry."}`.trim(),
          });
          return;
        }
        const text = `Drawn with ${model.displayName}.`;
        const result = await persistChatImage({
          userId: user.id,
          conversationId: conversation.id,
          turnId,
          prompt: imagePrompt,
          bytes: file.bytes,
          mime: file.mime,
          provider: model.provider,
          modelId: model.modelId,
          content: text,
        });
        await recordUsage({ userId: user.id, provider: model.provider, modelId: model.modelId, useCase: "images", promptTokens: estimateTokens(imagePrompt), completionTokens: 1000 });
        send({ type: "image", url: result.item.preview, title: result.item.title, mime: result.mime, name: result.name, href: result.href });
        send({ type: "delta", text });
        send({ type: "done", conversationId: conversation.id, userMessageId: userRow.id, assistantMessageId: result.assistant.id });
        return;
      }

      const fileKind = requestedFile(body.content);
      if (isNewDeckRequest(body.content)) {
        const choice = await chooseModel(user, body.content, body.modelRef, new Set(keys.keys()));
        const key = choice.primary ? keys.get(choice.primary.provider) : undefined;
        const count = 9;
        const designed = choice.primary && key
          ? await generateDeckWithModel({
            prompt: body.content,
            count,
            model: choice.primary,
            key,
            signal,
            recordUsage: (usage) => recordUsage({ userId: user.id, useCase: "slides", ...usage }),
          })
          : designDeckLocal({ prompt: body.content, count });
        const deck = await persistDesignedDeck(user.id, body.content, designed);
        const href = `/slides/${deck.id}`;
        const name = `${deck.title}.kibotai-deck`;
        const mime = "application/vnd.kibotai.deck+json";
        const text = `Created your ${designed.slides.length}-slide presentation.`;
        const assistant = await prisma.message.create({
          data: {
            conversationId: conversation.id,
            turnId,
            role: "assistant",
            content: text,
            attachmentsJson: JSON.stringify([{ name, mime, href }]),
          },
        });
        send({ type: "file", name, href, mime });
        send({ type: "delta", text });
        send({ type: "done", conversationId: conversation.id, userMessageId: userRow.id, assistantMessageId: assistant.id });
        return;
      }
      const earlier = prior.filter((message) => message.role === "assistant").map((message) => message.content);
      if (fileKind && refersToEarlier(body.content)) {
        const plan = resolveChatFile({ request: body.content, earlier, quote });
        if (!plan.ok) {
          await prisma.message.create({ data: { conversationId: conversation.id, turnId, role: "assistant", content: plan.message } });
          send({ type: "delta", text: plan.message });
          send({ type: "done", conversationId: conversation.id, userMessageId: userRow.id });
          return;
        }
        const file = await buildChatFile(user.id, plan.body, plan.format, plan.title);
        const assistantRow = await prisma.message.create({
          data: {
            conversationId: conversation.id,
            turnId,
            role: "assistant",
            content: plan.ack,
            attachmentsJson: JSON.stringify([{ name: file.name, mime: file.mime, href: file.href }]),
          },
        });
        send({ type: "file", name: file.name, href: file.href, mime: file.mime });
        send({ type: "delta", text: plan.ack });
        send({ type: "done", conversationId: conversation.id, userMessageId: userRow.id, assistantMessageId: assistantRow.id });
        return;
      }

      if (!fileKind && (intent === "video" || intent === "slides" || intent === "websites" || intent === "documents")) {
        const href = intent === "video" ? `/videos?prompt=${encodeURIComponent(body.content)}` : intent === "slides" ? `/slides?prompt=${encodeURIComponent(body.content)}` : intent === "websites" ? `/websites?prompt=${encodeURIComponent(body.content)}` : `/documents?prompt=${encodeURIComponent(body.content)}`;
        const label = intent === "video" ? "Video Studio" : intent === "slides" ? "Slides" : intent === "websites" ? "Websites" : "Documents";
        const text = `This belongs in ${label}. Open it with your prompt already filled in: ${href}`;
        await prisma.message.create({ data: { conversationId: conversation.id, turnId, role: "assistant", content: text } });
        send({ type: "delta", text });
        send({ type: "done", conversationId: conversation.id, userMessageId: userRow.id });
        return;
      }

      const choice = await chooseModel(user, body.content, body.modelRef, new Set(keys.keys()));
      if (!choice.primary) {
        const text = `Add a provider key in Settings and ${brand.routerName} will pick a real model for this.`;
        await prisma.message.create({ data: { conversationId: conversation.id, turnId, role: "assistant", content: text } });
        send({ type: "delta", text });
        send({ type: "done", conversationId: conversation.id, userMessageId: userRow.id });
        return;
      }
      let text = "";
      let provider: ProviderId = choice.primary.provider;
      let modelId = choice.primary.modelId;
      let promptTokens = 0;
      let completionTokens = 0;
      send({ type: "model", provider, modelId, name: choice.primary.displayName });
      const routed = skillsForRequest(request, "chat", body.content);
      void auditSkills(user.id, "chat", routed.skills.map((skill) => skill.id));
      send({ type: "skills", skills: routed.chips });
      const prepared = await contextualize(user.id, conversation.id, messages, body.content, parseSkillPrefs(request.headers.get("x-kibotai-skill-prefs")));
      if (fileKind) {
        prepared[0] = { role: "system", content: `${prepared[0]?.content ?? ""}\n\n${FILE_TOOL_INSTRUCTION}` };
        send({ type: "status", message: "Building the file…" });
      }
      for await (const event of streamTurn({ chain: choice.chain, keys, messages: prepared, signal })) {
        if (event.type === "delta") {
          text += event.text;
          provider = event.provider;
          modelId = event.modelId;
          if (!fileKind) send({ type: "delta", text: event.text });
        } else if (event.type === "usage") {
          promptTokens += event.promptTokens;
          completionTokens += event.completionTokens;
          provider = event.provider;
          modelId = event.modelId;
        } else if (event.type === "fallback") {
          send({ type: "fallback", message: `${event.from} failed. Trying ${event.to}.` });
        } else if (event.type === "done") {
          text = event.text || text;
          provider = event.provider;
          modelId = event.modelId;
        }
      }
      if (fileKind) {
        const plan = resolveChatFile({ request: body.content, earlier, quote, modelOutput: text });
        const visible = plan.ok ? plan.ack : plan.message;
        const assistantRow = await prisma.message.create({
          data: {
            conversationId: conversation.id,
            turnId,
            role: "assistant",
            content: visible,
            provider,
            modelId,
            status: "complete",
            attachmentsJson: "[]",
          },
        });
        if (plan.ok) {
          const file = await buildChatFile(user.id, plan.body, plan.format, plan.title);
          await prisma.message.update({
            where: { id: assistantRow.id },
            data: { attachmentsJson: JSON.stringify([{ name: file.name, mime: file.mime, href: file.href }]) },
          });
          send({ type: "file", name: file.name, href: file.href, mime: file.mime });
        }
        send({ type: "delta", text: visible });
        await recordUsage({ userId: user.id, provider, modelId, useCase: choice.useCase, promptTokens, completionTokens: estimateTokens(visible) });
        send({ type: "done", conversationId: conversation.id, provider, modelId, userMessageId: userRow.id, assistantMessageId: assistantRow.id });
        return;
      }
      if (!promptTokens) promptTokens = estimateTokens(messages.map((item) => item.content).join(" "));
      if (!completionTokens) completionTokens = estimateTokens(text);
      const assistantRow = await prisma.message.create({
        data: { conversationId: conversation.id, turnId, role: "assistant", content: text, provider, modelId, status: "complete" },
      });
      await recordUsage({ userId: user.id, provider, modelId, useCase: choice.useCase, promptTokens, completionTokens });
      send({ type: "done", conversationId: conversation.id, provider, modelId, userMessageId: userRow.id, assistantMessageId: assistantRow.id });
      } finally {
        try {
          await rememberExchange({ userId: user.id, conversationId: conversation.id, title: conversationTitle, userText: body.content, assistantText: "" });
        } catch (error) {
          console.error("Could not update chat memory.", error);
        }
      }
    }, request.signal);
  } catch (error) {
    return fail(error);
  }
}
