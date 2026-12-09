export type VoiceProviderChoice = {
  mode: "openai-realtime" | "gemini-live" | "xai-realtime" | "pipeline";
  provider?: string;
  modelId?: string;
  reason: string;
};

export function chooseVoiceMode(models: { provider: string; modelId: string; capabilities?: string[] }[]): VoiceProviderChoice {
  const realtime = models.find((model) => model.provider === "openai" && /realtime|gpt-4o|gpt-5|gpt-4\.1/i.test(model.modelId) && !/embed|whisper|tts|transcribe|mini-tts/i.test(model.modelId));
  if (realtime) return { mode: "openai-realtime", provider: "openai", modelId: /realtime/i.test(realtime.modelId) ? realtime.modelId : "gpt-4o-realtime-preview", reason: "OpenAI realtime session" };
  const gemini = models.find((model) => model.provider === "google" && /gemini/i.test(model.modelId) && !/embed|imagen|image/i.test(model.modelId));
  if (gemini) return { mode: "gemini-live", provider: "google", modelId: gemini.modelId, reason: "Gemini Live" };
  const xai = models.find((model) => model.provider === "xai" && /grok/i.test(model.modelId));
  if (xai) return { mode: "xai-realtime", provider: "xai", modelId: xai.modelId, reason: "xAI realtime" };
  const chat = models.find((model) => !model.capabilities || model.capabilities.includes("chat") || model.capabilities.includes("tts"));
  return { mode: "pipeline", provider: chat?.provider, modelId: chat?.modelId, reason: chat ? "Speech-to-text, the agent loop, then speech" : "No voice-capable key. Browser speech and the agent loop." };
}

export const VOICES = ["alloy", "ash", "coral", "echo", "sage", "shimmer", "verse", "marin"] as const;

export function clampRate(value: number) {
  if (!Number.isFinite(value)) return 1;
  return Math.min(1.4, Math.max(0.7, value));
}
