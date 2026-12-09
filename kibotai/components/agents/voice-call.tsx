"use client";

import { useEffect, useRef, useState } from "react";
import { Mic, MicOff, PhoneOff, Radio } from "lucide-react";
import { Mascot } from "@/components/mascot/mascot";
import { Button } from "@/components/ui/button";
import { expressionFor, initialVoiceState, shouldInterrupt, voiceStep, type VoiceEvent, type VoiceState } from "@/lib/agents/voice-machine";
import type { MascotConfig } from "@/lib/mascot";
import { readEventStream } from "@/lib/client";
import { FileCard } from "@/components/chat/file-card";

type SpeechRec = {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((event: { resultIndex: number; results: { isFinal: boolean; 0: { transcript: string } }[] }) => void) | null;
  onspeechstart: (() => void) | null;
  onspeechend: (() => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
};

type Session = {
  mode: string;
  transport: "pipeline" | "webrtc";
  clientSecret?: string;
  realtimeUrl?: string;
  modelId?: string;
  voice: string;
  rate: number;
  pushToTalk: boolean;
  reason: string;
};

export function VoiceCall({
  agentId,
  name,
  mascot,
  onClose,
  onTranscript,
}: {
  agentId: string;
  name: string;
  mascot: MascotConfig;
  onClose: () => void;
  onTranscript?: (role: "user" | "agent", text: string) => void;
}) {
  const [state, setState] = useState<VoiceState>(() => initialVoiceState(false));
  const [files, setFiles] = useState<{ name: string; href: string; mime: string }[]>([]);
  const [captions, setCaptions] = useState("");
  const stateRef = useRef(state);
  const sessionRef = useRef<Session | null>(null);
  const recRef = useRef<SpeechRec | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const pcRef = useRef<RTCPeerConnection | null>(null);
  stateRef.current = state;

  function apply(event: VoiceEvent) {
    setState((current) => {
      const next = voiceStep(current, event);
      stateRef.current = next;
      return next;
    });
  }

  useEffect(() => {
    let cancelled = false;
    async function start() {
      apply({ type: "call" });
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        if (cancelled) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }
        apply({ type: "mic-granted" });
        const response = await fetch(`/api/agents/${agentId}/voice`, { method: "POST" });
        const session = (await response.json()) as Session;
        if (!response.ok) {
          apply({ type: "connect-failed", message: "Could not open a voice session." });
          return;
        }
        sessionRef.current = session;
        if (session.pushToTalk) apply({ type: "toggle-ptt", enabled: true });
        if (session.transport === "webrtc" && session.clientSecret) {
          const ok = await connectRealtime(stream, session);
          apply(ok ? { type: "connected", mode: "realtime" } : { type: "connected", mode: "pipeline" });
          if (!ok) startRecognition();
        } else {
          apply({ type: "connected", mode: "pipeline" });
          startRecognition();
        }
      } catch {
        apply({ type: "mic-denied", message: "Allow the microphone for this call, then try again." });
      }
    }
    void start();
    return () => {
      cancelled = true;
      recRef.current?.abort();
      audioRef.current?.pause();
      pcRef.current?.close();
    };
    // The call starts once per open.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [agentId]);

  function startRecognition() {
    const Ctor = (window as unknown as { SpeechRecognition?: new () => SpeechRec; webkitSpeechRecognition?: new () => SpeechRec }).SpeechRecognition
      || (window as unknown as { webkitSpeechRecognition?: new () => SpeechRec }).webkitSpeechRecognition;
    if (!Ctor) {
      apply({ type: "error", message: "This browser has no speech recognition. Type in the thread, or use a Chromium browser." });
      return;
    }
    const rec = new Ctor();
    rec.continuous = true;
    rec.interimResults = true;
    rec.lang = "en-US";
    rec.onresult = (event) => {
      let interim = "";
      let finalText = "";
      for (let i = event.resultIndex; i < event.results.length; i += 1) {
        const piece = event.results[i][0]?.transcript || "";
        if (event.results[i].isFinal) finalText += piece;
        else interim += piece;
      }
      setCaptions(interim || finalText);
      if (finalText.trim()) {
        apply({ type: "speech-end", text: finalText.trim() });
        void runTurn(finalText.trim());
      }
    };
    rec.onspeechstart = () => {
      if (shouldInterrupt(stateRef.current, { type: "speech-start" })) {
        audioRef.current?.pause();
        apply({ type: "barge-in" });
      } else apply({ type: "speech-start" });
    };
    rec.onspeechend = () => undefined;
    rec.onerror = (event) => {
      if (event.error === "not-allowed") apply({ type: "mic-denied" });
      else if (event.error !== "no-speech" && event.error !== "aborted") apply({ type: "error", message: "Speech recognition stopped. Hang up and call again." });
    };
    recRef.current = rec;
    try { rec.start(); } catch { /* already started */ }
  }

  async function connectRealtime(stream: MediaStream, session: Session) {
    try {
      const pc = new RTCPeerConnection();
      pcRef.current = pc;
      stream.getTracks().forEach((track) => pc.addTrack(track, stream));
      const remote = new Audio();
      remote.autoplay = true;
      audioRef.current = remote;
      pc.ontrack = (event) => {
        remote.srcObject = event.streams[0];
        apply({ type: "agent-start" });
      };
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      const response = await fetch(`${session.realtimeUrl}?model=${encodeURIComponent(session.modelId || "gpt-4o-realtime-preview")}`, {
        method: "POST",
        headers: { Authorization: `Bearer ${session.clientSecret}`, "Content-Type": "application/sdp" },
        body: offer.sdp,
      });
      if (!response.ok) return false;
      await pc.setRemoteDescription({ type: "answer", sdp: await response.text() });
      return true;
    } catch {
      return false;
    }
  }

  async function runTurn(text: string) {
    onTranscript?.("user", text);
    apply({ type: "agent-start" });
    let answer = "";
    try {
      const response = await fetch(`/api/agents/${agentId}/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content: text }),
      });
      if (!response.ok) {
        apply({ type: "error", message: "The agent could not take that turn." });
        return;
      }
      await readEventStream(response, (event) => {
        if (event.type === "status" && typeof event.message === "string") apply({ type: "tool", name: "status", status: event.message });
        if (event.type === "file") setFiles((current) => [...current, { name: String(event.name), href: String(event.href), mime: String(event.mime || "") }]);
        if (event.type === "delta" && typeof event.text === "string") answer = event.text;
      });
      if (stateRef.current.interrupted) return;
      onTranscript?.("agent", answer);
      await speak(answer);
      apply({ type: "agent-done", text: answer });
    } catch {
      apply({ type: "error", message: "The call lost the agent for a moment." });
    }
  }

  async function speak(text: string) {
    const session = sessionRef.current;
    const spoken = text.replace(/\s+/g, " ").slice(0, 700);
    if (!spoken) return;
    const response = await fetch("/api/voice/speak", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: spoken, voice: session?.voice, rate: session?.rate }),
    });
    if (response.headers.get("content-type")?.includes("audio")) {
      const url = URL.createObjectURL(await response.blob());
      const audio = new Audio(url);
      audioRef.current = audio;
      audio.playbackRate = session?.rate || 1;
      const context = new AudioContext();
      const source = context.createMediaElementSource(audio);
      const analyser = context.createAnalyser();
      analyser.fftSize = 256;
      source.connect(analyser);
      analyser.connect(context.destination);
      const data = new Uint8Array(analyser.frequencyBinCount);
      let frame = 0;
      const tick = () => {
        analyser.getByteTimeDomainData(data);
        let sum = 0;
        for (const value of data) sum += Math.abs(value - 128);
        apply({ type: "agent-level", level: Math.min(1, sum / data.length / 32) });
        if (!audio.paused) frame = requestAnimationFrame(tick);
      };
      frame = requestAnimationFrame(tick);
      await audio.play();
      cancelAnimationFrame(frame);
      await context.close();
      return;
    }
    await new Promise<void>((resolve) => {
      const synth = window.speechSynthesis;
      if (!synth) return resolve();
      const utter = new SpeechSynthesisUtterance(spoken);
      utter.rate = session?.rate || 1;
      utter.onboundary = () => apply({ type: "agent-level", level: 0.6 });
      utter.onend = () => resolve();
      utter.onerror = () => resolve();
      synth.cancel();
      synth.speak(utter);
    });
  }

  function hangup() {
    recRef.current?.abort();
    window.speechSynthesis?.cancel();
    audioRef.current?.pause();
    pcRef.current?.close();
    apply({ type: "hangup" });
    onClose();
  }

  const expression = expressionFor(state);
  return (
    <section className="fixed inset-0 z-50 grid place-items-center bg-ink/40 p-4" role="dialog" aria-label={`Call with ${name}`}>
      <div className="w-full max-w-md rounded-[28px] bg-surface p-6 shadow-[var(--shadow-pop)]">
        <div className="flex flex-col items-center text-center">
          <Mascot config={mascot} state={expression === "working" ? "listening" : expression === "talking" ? "talking" : expression} level={state.level} size={140} label={name} />
          <h2 className="mt-3 text-xl font-semibold">{name}</h2>
          <p className="text-sm text-muted">{state.status}</p>
          <p className="mt-1 text-xs uppercase tracking-wide text-muted">{state.mode === "realtime" ? "Live voice" : state.mode === "pipeline" ? "Speech pipeline" : "Connecting"}</p>
          {captions ? <p className="mt-4 min-h-12 text-sm" aria-live="polite">{captions}</p> : <p className="mt-4 min-h-12 text-sm text-muted">Captions appear as you speak.</p>}
          {state.error ? <p className="mt-2 text-sm text-danger" role="alert">{state.error}</p> : null}
        </div>
        <ul className="mt-3 space-y-2">{files.map((file) => <li key={file.href}><FileCard name={file.name} href={file.href} mime={file.mime} /></li>)}</ul>
        <div className="mt-4 flex items-center justify-center gap-2">
          <Button type="button" variant={state.muted ? "danger" : "secondary"} aria-label={state.muted ? "Unmute" : "Mute"} onClick={() => apply(state.muted ? { type: "unmute" } : { type: "mute" })}>{state.muted ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}</Button>
          <Button type="button" variant={state.pushToTalk ? "default" : "secondary"} aria-label="Push to talk" onClick={() => apply({ type: "toggle-ptt", enabled: !state.pushToTalk })}><Radio className="h-4 w-4" /></Button>
          <Button type="button" variant="danger" aria-label="Hang up" onClick={hangup}><PhoneOff className="h-4 w-4" /></Button>
        </div>
        {state.pushToTalk ? (
          <button type="button" className="mt-3 h-12 w-full rounded-full bg-ink text-white" onPointerDown={() => apply({ type: "ptt-down" })} onPointerUp={() => { const text = captions.trim(); apply({ type: "ptt-up", text }); if (text) void runTurn(text); }}>Hold to talk</button>
        ) : null}
        <p className="mt-3 text-center text-xs text-muted">Esc hangs up. M mutes. Space holds push-to-talk when that mode is on.</p>
      </div>
    </section>
  );
}
