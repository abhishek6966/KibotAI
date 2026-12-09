import { describe, expect, it } from "vitest";
import { initialVoiceState, shouldInterrupt, voiceStep } from "@/lib/agents/voice-machine";
import { chooseVoiceMode, clampRate } from "@/lib/agents/voice-session";

describe("voice turn taking", () => {
  it("walks from call to listening and commits a final utterance", () => {
    let state = initialVoiceState();
    state = voiceStep(state, { type: "call" });
    expect(state.phase).toBe("permission");
    state = voiceStep(state, { type: "mic-granted" });
    state = voiceStep(state, { type: "connected", mode: "pipeline" });
    expect(state.phase).toBe("listening");
    state = voiceStep(state, { type: "speech-end", text: "   " });
    expect(state.phase).toBe("listening");
    state = voiceStep(state, { type: "speech-end", text: "make me a deck on monkeys" });
    expect(state.phase).toBe("thinking");
    expect(state.captions[0]?.text).toContain("deck");
    state = voiceStep(state, { type: "agent-start" });
    expect(state.phase).toBe("speaking");
    state = voiceStep(state, { type: "agent-done", text: "The deck is ready." });
    expect(state.phase).toBe("listening");
    expect(state.captions.some((line) => line.role === "agent")).toBe(true);
  });

  it("barges in, mutes, and hangs up", () => {
    let state = voiceStep(voiceStep(voiceStep(initialVoiceState(), { type: "call" }), { type: "mic-granted" }), { type: "connected", mode: "realtime" });
    state = voiceStep(state, { type: "agent-start" });
    expect(shouldInterrupt(state, { type: "speech-start" })).toBe(true);
    state = voiceStep(state, { type: "barge-in" });
    expect(state.phase).toBe("listening");
    expect(state.interrupted).toBe(true);
    state = voiceStep(state, { type: "mute" });
    expect(state.phase).toBe("muted");
    state = voiceStep(state, { type: "unmute" });
    expect(state.phase).toBe("listening");
    state = voiceStep(state, { type: "hangup" });
    expect(state.phase).toBe("ended");
    expect(voiceStep(state, { type: "speech-end", text: "still talking" }).phase).toBe("ended");
  });

  it("holds push-to-talk until release and blocks a denied mic", () => {
    let state = initialVoiceState(true);
    state = voiceStep(state, { type: "call" });
    state = voiceStep(state, { type: "mic-granted" });
    state = voiceStep(state, { type: "connected", mode: "pipeline" });
    expect(state.phase).toBe("push-to-talk");
    state = voiceStep(state, { type: "ptt-down" });
    state = voiceStep(state, { type: "ptt-up", text: "hello" });
    expect(state.phase).toBe("thinking");
    const denied = voiceStep(voiceStep(initialVoiceState(), { type: "call" }), { type: "mic-denied" });
    expect(denied.phase).toBe("error");
  });

  it("picks a realtime provider when a capable key is connected", () => {
    expect(chooseVoiceMode([{ provider: "openai", modelId: "gpt-4o-realtime-preview", capabilities: ["chat"] }]).mode).toBe("openai-realtime");
    expect(chooseVoiceMode([{ provider: "google", modelId: "gemini-2.5-flash", capabilities: ["chat"] }]).mode).toBe("gemini-live");
    expect(chooseVoiceMode([{ provider: "anthropic", modelId: "claude", capabilities: ["chat"] }]).mode).toBe("pipeline");
    expect(clampRate(9)).toBe(1.4);
  });
});
