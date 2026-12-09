import { NextResponse } from "next/server";
import { z } from "zod";
import { apiUser, unauthorized } from "@/lib/server/http";
import { loadKeys } from "@/lib/server/store";
import { probeProvider, type ProbeKind } from "@/lib/providers/connection-test";

const schema = z.object({
  kind: z.enum(["llm", "image", "embeddings", "tts", "stt"]),
  endpoint: z.string().url().optional(),
  provider: z.string().max(40).optional(),
});

const DEFAULTS: Record<ProbeKind, string> = {
  llm: "https://api.openai.com/v1/chat/completions",
  image: "https://api.openai.com/v1/images/generations",
  embeddings: "https://api.openai.com/v1/embeddings",
  tts: "https://api.openai.com/v1/audio/speech",
  stt: "https://api.openai.com/v1/audio/transcriptions",
};

export async function POST(request: Request) {
  const user = await apiUser();
  if (!user) return unauthorized();
  const body = schema.parse(await request.json());
  const keys = await loadKeys(user.id);
  const provider = body.provider || "openai";
  const key = keys.get(provider);
  const result = await probeProvider({
    kind: body.kind,
    endpoint: body.endpoint || DEFAULTS[body.kind],
    key,
  });
  return NextResponse.json(result);
}
