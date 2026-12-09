export type VoicePhase = "idle" | "permission" | "connecting" | "listening" | "thinking" | "speaking" | "muted" | "push-to-talk" | "error" | "ended";

export type VoiceMode = "realtime" | "pipeline" | null;

export type Caption = { role: "user" | "agent"; text: string };

export type VoiceState = {
  phase: VoicePhase;
  mode: VoiceMode;
  muted: boolean;
  pushToTalk: boolean;
  pttHeld: boolean;
  resume: VoicePhase;
  captions: Caption[];
  status: string;
  level: number;
  expression: "idle" | "listening" | "thinking" | "speaking" | "error";
  interrupted: boolean;
  error: string;
};

export type VoiceEvent =
  | { type: "call" }
  | { type: "mic-granted" }
  | { type: "mic-denied"; message?: string }
  | { type: "connected"; mode: "realtime" | "pipeline" }
  | { type: "connect-failed"; message: string }
  | { type: "speech-start" }
  | { type: "speech-end"; text: string }
  | { type: "ptt-down" }
  | { type: "ptt-up"; text: string }
  | { type: "mute" }
  | { type: "unmute" }
  | { type: "agent-start"; text?: string }
  | { type: "agent-level"; level: number }
  | { type: "agent-done"; text?: string }
  | { type: "barge-in" }
  | { type: "tool"; name: string; status: string }
  | { type: "hangup" }
  | { type: "error"; message: string }
  | { type: "toggle-ptt"; enabled: boolean };

export function initialVoiceState(pushToTalk = false): VoiceState {
  return {
    phase: "idle",
    mode: null,
    muted: false,
    pushToTalk,
    pttHeld: false,
    resume: "listening",
    captions: [],
    status: "Ready to call",
    level: 0,
    expression: "idle",
    interrupted: false,
    error: "",
  };
}

function listenPhase(state: VoiceState): VoicePhase {
  return state.pushToTalk ? "push-to-talk" : "listening";
}

export function voiceStep(state: VoiceState, event: VoiceEvent): VoiceState {
  if (event.type === "hangup") return { ...state, phase: "ended", level: 0, expression: "idle", status: "Call ended", pttHeld: false };
  if (event.type === "toggle-ptt") return { ...state, pushToTalk: event.enabled, phase: state.phase === "listening" || state.phase === "push-to-talk" ? (event.enabled ? "push-to-talk" : "listening") : state.phase };
  if (state.phase === "ended") return state;

  if (event.type === "error") return { ...state, phase: "error", expression: "error", error: event.message, status: event.message, level: 0 };
  if (event.type === "mic-denied") return { ...state, phase: "error", expression: "error", error: event.message || "Microphone permission was blocked.", status: "Microphone blocked" };

  if (event.type === "mute") {
    if (state.phase === "muted" || state.phase === "idle") return state;
    return { ...state, muted: true, resume: state.phase, phase: "muted", status: "Muted", level: 0, expression: "idle" };
  }
  if (event.type === "unmute" && state.phase === "muted") {
    const phase = state.resume === "muted" ? listenPhase(state) : state.resume;
    return { ...state, muted: false, phase, expression: phase === "speaking" ? "speaking" : phase === "thinking" ? "thinking" : "listening", status: "Live" };
  }

  switch (state.phase) {
    case "idle":
      if (event.type === "call") return { ...state, phase: "permission", expression: "thinking", status: "Asking for the microphone" };
      return state;
    case "permission":
      if (event.type === "mic-granted") return { ...state, phase: "connecting", expression: "thinking", status: "Connecting" };
      return state;
    case "connecting":
      if (event.type === "connected") return { ...state, phase: listenPhase(state), mode: event.mode, expression: "listening", status: event.mode === "realtime" ? "Live voice" : "Listening", error: "" };
      if (event.type === "connect-failed") return { ...state, phase: "error", expression: "error", error: event.message, status: event.message };
      return state;
    case "listening":
    case "push-to-talk":
      if (event.type === "agent-start") return { ...state, phase: "speaking", expression: "speaking", status: "Speaking", level: 0.4 };
      if (event.type === "ptt-down" && state.pushToTalk) return { ...state, pttHeld: true, expression: "listening", status: "Hold to talk" };
      if (event.type === "speech-start" && !state.pushToTalk) return { ...state, expression: "listening", status: "Hearing you" };
      if ((event.type === "speech-end" && !state.pushToTalk) || (event.type === "ptt-up" && state.pushToTalk)) {
        const text = event.text.trim();
        if (!text) return { ...state, pttHeld: false, expression: "listening", status: "Listening" };
        return {
          ...state,
          phase: "thinking",
          pttHeld: false,
          expression: "thinking",
          status: "Working",
          interrupted: false,
          captions: [...state.captions, { role: "user", text }],
        };
      }
      return state;
    case "thinking":
      if (event.type === "tool") return { ...state, status: event.status || event.name, expression: "thinking" };
      if (event.type === "agent-start") {
        return { ...state, phase: "speaking", expression: "speaking", status: "Speaking", level: 0.4 };
      }
      if (event.type === "speech-start" || event.type === "barge-in") {
        return { ...state, phase: listenPhase(state), expression: "listening", interrupted: true, status: "Interrupted", level: 0 };
      }
      return state;
    case "speaking":
      if (event.type === "agent-level") return { ...state, level: Math.max(0, Math.min(1, event.level)) };
      if (event.type === "tool") return { ...state, status: event.status };
      if (event.type === "barge-in" || event.type === "speech-start") {
        return { ...state, phase: listenPhase(state), expression: "listening", interrupted: true, level: 0, status: "Listening again" };
      }
      if (event.type === "agent-done") {
        const text = event.text?.trim();
        return {
          ...state,
          phase: listenPhase(state),
          expression: "listening",
          level: 0,
          status: "Listening",
          captions: text ? [...state.captions, { role: "agent", text }] : state.captions,
        };
      }
      return state;
    default:
      return state;
  }
}

export function shouldInterrupt(state: VoiceState, event: VoiceEvent) {
  return (state.phase === "speaking" || state.phase === "thinking") && (event.type === "barge-in" || event.type === "speech-start");
}

export function expressionFor(state: VoiceState) {
  if (state.phase === "error") return "error" as const;
  if (state.phase === "speaking") return "talking" as const;
  if (state.phase === "thinking") return "thinking" as const;
  if (state.phase === "listening" || state.phase === "push-to-talk" || state.pttHeld) return "working" as const;
  return "idle" as const;
}
