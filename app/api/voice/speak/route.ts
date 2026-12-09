import { NextResponse } from "next/server";
import { z } from "zod";
import { apiUser, unauthorized } from "@/lib/server/http";
import { loadKeys, loadModels } from "@/lib/server/store";
import { clampRate } from "@/lib/agents/voice-session";

const schema = z.object({
  text: z.string().trim().min(1).max(4000),
  voice: z.string().max(40).optional(),
  rate: z.number().optional(),
});

export async function POST(request: Request) {
  const user = await apiUser();
  if (!user) return unauthorized();
  const body = schema.parse(await request.json());
  const models = await loadModels(user.id);
  const keys = await loadKeys(user.id);
  const openai = models.find((model) => model.provider === "openai" && keys.has("openai"));
  if (openai) {
    const response = await fetch("https://api.openai.com/v1/audio/speech", {
      method: "POST",
      headers: { Authorization: `Bearer ${keys.get("openai")}`, "Content-Type": "application/json" },
      body: JSON.stringify({ model: "tts-1", voice: body.voice || "alloy", input: body.text.slice(0, 4000), speed: clampRate(body.rate ?? 1) }),
    });
    if (response.ok) {
      const bytes = Buffer.from(await response.arrayBuffer());
      return new Response(bytes, { headers: { "Content-Type": "audio/mpeg", "Cache-Control": "no-store" } });
    }
  }
  const google = models.find((model) => model.provider === "google" && keys.has("google") && /tts|gemini/i.test(model.modelId));
  if (google && keys.get("google")) {
    return NextResponse.json({ fallback: "browser", text: body.text, rate: clampRate(body.rate ?? 1), note: "Gemini is connected for the reply. Speech uses the browser voice so the key is not sent to the page." });
  }
  return NextResponse.json({ fallback: "browser", text: body.text, rate: clampRate(body.rate ?? 1), note: "No provider speech model is connected. The browser will speak." });
}
