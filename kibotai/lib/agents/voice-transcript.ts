import type { Caption, VoiceEvent, VoiceState } from "@/lib/agents/voice-machine";
import { shouldInterrupt, voiceStep } from "@/lib/agents/voice-machine";
import { extractMemories, type MemoryDraft } from "@/lib/agents/memory-rank";

export function spokenProgress(tool: string, status: string) {
  return `Working on ${tool}. ${status}`.slice(0, 180);
}

export function applyVoice(state: VoiceState, event: VoiceEvent) {
  const interrupt = shouldInterrupt(state, event);
  const next = voiceStep(state, event);
  return { state: next, interrupt };
}

export function appendStream(caption: string, token: string) {
  return `${caption}${token}`.slice(0, 4000);
}

export function memoriesFromTranscript(captions: Caption[], scope: "agent" | "team" = "agent"): MemoryDraft[] {
  const text = captions.map((line) => `${line.role}: ${line.text}`).join("\n");
  const extracted = extractMemories(text, scope);
  if (extracted.length) return extracted;
  const last = captions.filter((line) => line.role === "user").at(-1);
  if (!last) return [];
  return [{ content: `Call note: ${last.text}`.slice(0, 240), kind: "fact", scope }];
}
