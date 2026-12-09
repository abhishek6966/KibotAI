import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { chooseVoiceMode, clampRate } from "@/lib/agents/voice-session";
import { apiUser, fail, unauthorized } from "@/lib/server/http";
import { loadKeys, loadModels } from "@/lib/server/store";
import { jsonParse } from "@/lib/utils";

export async function POST(_request: Request, context: { params: Promise<{ id: string }> }) {
  const user = await apiUser();
  if (!user) return unauthorized();
  try {
    const { id } = await context.params;
    const agent = await prisma.agent.findFirst({ where: { id, userId: user.id } });
    if (!agent) return fail(new Error("Agent not found."), 404);
    const models = await loadModels(user.id);
    const keys = await loadKeys(user.id);
    const connected = models.filter((model) => keys.has(model.provider));
    const choice = chooseVoiceMode(connected);
    const voice = jsonParse<{ voice?: string; rate?: number; pushToTalk?: boolean }>(agent.voiceJson, {});
    const payload: Record<string, unknown> = {
      mode: choice.mode,
      transport: "pipeline" as "pipeline" | "webrtc",
      provider: choice.provider ?? null,
      modelId: choice.modelId ?? null,
      reason: choice.reason,
      voice: voice.voice || "alloy",
      rate: clampRate(voice.rate ?? 1),
      pushToTalk: Boolean(voice.pushToTalk),
      agentName: agent.name,
    };
    if (choice.mode === "openai-realtime" && choice.provider) {
      const key = keys.get(choice.provider);
      if (key) {
        const response = await fetch("https://api.openai.com/v1/realtime/sessions", {
          method: "POST",
          headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
          body: JSON.stringify({ model: choice.modelId || "gpt-4o-realtime-preview", voice: voice.voice || "alloy" }),
        });
        if (response.ok) {
          const json = (await response.json()) as { client_secret?: { value?: string } };
          if (json.client_secret?.value) {
            payload.transport = "webrtc";
            payload.clientSecret = json.client_secret.value;
            payload.realtimeUrl = "https://api.openai.com/v1/realtime";
          }
        } else {
          payload.mode = "pipeline";
          payload.reason = "OpenAI realtime did not issue a session. Using speech-to-text, the agent loop, and speech.";
        }
      }
    }
    if (choice.mode === "gemini-live" || choice.mode === "xai-realtime") {
      payload.transport = "pipeline";
      payload.reason = `${choice.reason}. The provider key stays on the server. This call uses live captions, the agent loop, and speech.`;
    }
    return NextResponse.json(payload);
  } catch (error) {
    return fail(error);
  }
}
