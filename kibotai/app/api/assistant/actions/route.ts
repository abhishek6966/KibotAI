import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { apiUser, fail, unauthorized } from "@/lib/server/http";
import {
  CONNECTORS,
  browserTask,
  callRequest,
  mediaJob,
  meetingRequest,
  messageDraft,
  pageReport,
  providerReady,
  updateDraft,
  type Draft,
} from "@/lib/assistant/suite";

const draftSchema = z.object({
  channel: z.string().max(40),
  body: z.string().max(8000),
  status: z.enum(["held", "sent", "discarded"]),
});

const schema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("draft"), channel: z.string().max(40), body: z.string().min(1).max(8000) }),
  z.object({ kind: z.literal("draft-action"), draft: draftSchema, action: z.enum(["send", "edit", "discard"]), body: z.string().max(8000).optional() }),
  z.object({ kind: z.literal("call"), to: z.string().max(40) }),
  z.object({ kind: z.literal("meeting"), url: z.string().max(500) }),
  z.object({ kind: z.literal("media"), media: z.enum(["image", "video", "understand", "tts", "stt"]) }),
  z.object({ kind: z.literal("page"), title: z.string().max(120), points: z.array(z.object({ label: z.string().max(40), value: z.number() })).max(12) }),
  z.object({ kind: z.literal("browser"), task: z.enum(["shop", "travel", "track", "subscriptions", "purchase", "booking"]) }),
]);

function channelConnector(channel: string) {
  const id = channel === "email" ? "gmail" : channel;
  return CONNECTORS.find((item) => item.id === id);
}

export async function POST(request: Request) {
  const user = await apiUser();
  if (!user) return unauthorized();
  try {
    const body = schema.parse(await request.json());
    if (body.kind === "draft") {
      const draft = messageDraft(body.channel, body.body);
      await audit(user.id, "draft", "held", body.channel);
      return NextResponse.json({ draft });
    }
    if (body.kind === "draft-action") {
      const connector = channelConnector(body.draft.channel);
      if (body.action === "send" && connector && !providerReady(connector, process.env)) {
        await audit(user.id, "draft", "held", `${body.draft.channel} missing ${connector.env}`);
        return NextResponse.json({ draft: { ...body.draft, status: "held" } satisfies Draft, reason: `${connector.name} needs ${connector.env}. Nothing was sent.` });
      }
      const draft = updateDraft(body.draft, body.action, body.body);
      await audit(user.id, "draft", draft.status, body.draft.channel);
      return NextResponse.json({ draft, reason: draft.status === "sent" ? "Recorded. This server does not call the provider on its own." : undefined });
    }
    if (body.kind === "call") {
      const ready = providerReady(CONNECTORS.find((item) => item.id === "twilio")!, process.env);
      const call = callRequest(body.to, ready);
      await audit(user.id, "call", call.approval, body.to);
      return NextResponse.json({ call });
    }
    if (body.kind === "meeting") {
      const ready = providerReady(CONNECTORS.find((item) => item.id === "meetings")!, process.env);
      const meeting = meetingRequest(body.url, ready);
      await audit(user.id, "meeting", "held", meeting.consent);
      return NextResponse.json({ meeting });
    }
    if (body.kind === "media") {
      const env = body.media === "understand" ? "VIDEO_MODEL_KEY" : body.media === "tts" || body.media === "stt" ? "VOICE_MODEL_KEY" : "OPENAI_API_KEY";
      const job = mediaJob(body.media, Boolean(process.env[env]));
      return NextResponse.json({ job, env });
    }
    if (body.kind === "page") return NextResponse.json({ page: pageReport(body.title, body.points) });
    const task = browserTask(body.task);
    await audit(user.id, "browser", task.approval, body.task);
    return NextResponse.json({ task });
  } catch (error) {
    return fail(error);
  }
}

async function audit(userId: string, action: string, decision: string, detail: string) {
  await prisma.agentAudit.create({ data: { userId, agentName: "assistant", action, decision, detail } }).catch(() => undefined);
}
