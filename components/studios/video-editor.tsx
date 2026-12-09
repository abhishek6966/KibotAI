"use client";

import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Range, TextArea, TextInput } from "@/components/ui/bits";

export function VideoEditor({ title, src, model, seconds }: { title: string; src: string; model: string; seconds: number }) {
  const video = useRef<HTMLVideoElement>(null);
  const [start, setStart] = useState(0);
  const [end, setEnd] = useState(seconds || 5);
  const [speed, setSpeed] = useState(1);
  const [caption, setCaption] = useState("");
  const [ratio, setRatio] = useState("16:9");
  const [note, setNote] = useState("");
  const [clips, setClips] = useState([{ id: "a", start: 0, end: seconds || 5 }]);
  const [musicName, setMusicName] = useState("");
  const [music, setMusic] = useState<File | null>(null);
  const [volume, setVolume] = useState(0.7);
  const [fadeIn, setFadeIn] = useState(0.4);
  const [fadeOut, setFadeOut] = useState(0.8);
  const [status, setStatus] = useState("");
  const [grade, setGrade] = useState(1);
  const [ramp, setRamp] = useState(1);
  const [captions, setCaptions] = useState<string[]>([]);

  async function exportClip() {
    setStatus("Rendering…");
    const form = new FormData();
    form.set("caption", caption || title);
    form.set("seconds", String(Math.max(1, end - start)));
    form.set("width", ratio === "9:16" ? "720" : "1280");
    form.set("height", ratio === "9:16" ? "1280" : ratio === "1:1" ? "720" : "720");
    form.set("volume", String(volume));
    form.set("fadeIn", String(fadeIn));
    form.set("fadeOut", String(fadeOut));
    if (music) form.set("music", music);
    const response = await fetch("/api/videos/export", { method: "POST", body: form });
    if (!response.ok) {
      const body = await response.json().catch(() => ({ error: "Export failed." }));
      setStatus(body.error || "Export failed.");
      return;
    }
    const blob = await response.blob();
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "kibotai-edit.mp4";
    link.click();
    setStatus(music ? "Exported with the music track." : "Exported.");
  }

  return (
    <div className="flex min-h-full flex-col">
      <div className="grid min-h-0 flex-1 lg:grid-cols-[280px_1fr]">
        <aside className="border-r border-line p-4">
          <h1 className="text-sm font-medium">Editing this video</h1>
          <p className="mt-1 text-xs text-muted">{model} · {seconds}s</p>
          <label className="mt-4 block text-xs">Start frame <TextInput aria-label="Start" type="number" min={0} value={start} onChange={(event) => setStart(Number(event.target.value))} className="mt-1" /></label>
          <label className="mt-2 block text-xs">End frame <TextInput aria-label="End" type="number" min={0} value={end} onChange={(event) => setEnd(Number(event.target.value))} className="mt-1" /></label>
          <button type="button" className="mt-3 h-16 w-full rounded-2xl border border-dashed border-line text-sm">+ Add image references</button>
          <label className="mt-3 block text-xs">Describe your edits <TextArea value={note} onChange={(event) => setNote(event.target.value)} className="mt-1 min-h-24" rows={3} /></label>
          <p className="mt-3 text-xs">Aspect ratio</p>
          <div className="mt-1 grid grid-cols-3 gap-1">
            {["Auto", "16:9", "9:16", "1:1", "4:3", "3:4"].map((item) => (
              <Button key={item} size="sm" variant={ratio === item ? "default" : "secondary"} aria-pressed={ratio === item} onClick={() => setRatio(item)}>{item}</Button>
            ))}
          </div>
          <label className="mt-3 block text-xs">Speed <Range label="Speed" min={0.5} max={2} step={0.25} value={speed} onChange={(value) => { setSpeed(value); if (video.current) video.current.playbackRate = value; }} /></label>
          <label className="mt-2 block text-xs">Caption <TextInput aria-label="Caption" value={caption} onChange={(event) => setCaption(event.target.value)} className="mt-1" /></label>
          <Button size="sm" variant="secondary" className="mt-2" onClick={() => setCaptions((title || "Caption").split(/\s+/).reduce<string[]>((lines, word) => { const last = lines.at(-1) ?? ""; if (last.split(" ").length < 4) lines[lines.length - 1] = `${last} ${word}`.trim(); else lines.push(word); return lines; }, [""]))}>Auto captions</Button>
          {captions.length ? <ol className="mt-2 space-y-1 text-xs">{captions.map((line, lineIndex) => <li key={line}>{lineIndex + 1}. {line}</li>)}</ol> : null}
          <label className="mt-2 block text-xs">Grade <input aria-label="Grade" type="range" min={0.6} max={1.6} step={0.05} value={grade} onChange={(event) => setGrade(Number(event.target.value))} className="w-full" /></label>
          <label className="mt-2 block text-xs">Speed ramp end <input aria-label="Speed ramp" type="range" min={0.5} max={2} step={0.1} value={ramp} onChange={(event) => setRamp(Number(event.target.value))} className="w-full" /></label>
          <div className="mt-2 flex flex-wrap gap-1">{[["Talking", "16:9"], ["Story", "9:16"], ["Square", "1:1"]].map(([label, value]) => <Button key={label} size="sm" variant="secondary" onClick={() => setRatio(value)}>{label}</Button>)}</div>
          <Button className="mt-3 w-full" onClick={() => void exportClip()}>Export mp4</Button>
          <Button variant="secondary" className="mt-3 w-full" onClick={() => setClips((current) => {
            const clip = current[0];
            const mid = (clip.start + clip.end) / 2;
            return [{ ...clip, end: mid }, { id: "b", start: mid, end: clip.end }];
        })}>Split clip</Button>
          <ol className="mt-2 space-y-1 text-xs">{clips.map((clip, index) => <li key={clip.id}>Clip {index + 1}: {clip.start.toFixed(1)}s–{clip.end.toFixed(1)}s</li>)}</ol>
          {status ? <p className="mt-3 text-xs text-muted">{status}</p> : null}
        </aside>
        <div className="relative flex items-center justify-center bg-black/90 p-6">
          <div className={ratio === "9:16" ? "w-64" : "w-full max-w-3xl"}>
            {src ? (
              <>
                <video ref={video} src={src} controls className="w-full rounded-xl" style={{ filter: `saturate(${grade}) contrast(${grade})` }} onTimeUpdate={(event) => { const node = event.currentTarget; const span = Math.max(0.1, (end - start) || node.duration || 1); const t = Math.min(1, Math.max(0, (node.currentTime - start) / span)); node.playbackRate = speed + (ramp - speed) * t; }} />
                <a href={src} download="kibotai.mp4" className="mt-3 inline-flex h-10 items-center rounded-full bg-white px-4 text-sm text-ink">Download MP4</a>
              </>
            ) : <p className="text-white">No rendered file yet. Generate a clip in Video Studio first. If every provider failed, add an NVIDIA NIM key for Cosmos, a Gemini key with Veo, or a Hugging Face token.</p>}
            {caption ? <p className="pointer-events-none absolute bottom-10 left-0 right-0 text-center text-lg text-white">{caption}</p> : null}
          </div>
        </div>
      </div>
      <section className="border-t border-line bg-surface px-4 py-3" aria-label="Timeline">
        <div className="grid items-center gap-3 md:grid-cols-[88px_1fr]">
          <p className="text-xs font-medium">Video</p>
          <div className="h-10 rounded-lg bg-ink/90" style={{ width: `${Math.min(100, ((end - start) / Math.max(seconds, 1)) * 100)}%` }} />
          <p className="text-xs font-medium">Music</p>
          <div className="flex flex-wrap items-center gap-3">
            <label className="inline-flex h-10 cursor-pointer items-center rounded-full border border-dashed border-line px-3 text-sm">
              {musicName || "Add a music file"}
              <input aria-label="Music file" type="file" accept="audio/*" className="sr-only" onChange={(event) => { const file = event.target.files?.[0] ?? null; setMusic(file); setMusicName(file?.name ?? ""); }} />
            </label>
            {music ? <Button size="sm" variant="secondary" onClick={() => { setMusic(null); setMusicName(""); }}>Remove</Button> : null}
            <label className="w-36 text-xs">Volume <Range label="Music volume" min={0} max={1} step={0.05} value={volume} onChange={setVolume} /></label>
            <label className="text-xs">Fade in <TextInput aria-label="Fade in" type="number" min={0} max={6} step={0.1} value={fadeIn} onChange={(event) => setFadeIn(Number(event.target.value))} className="mt-1 w-20" /></label>
            <label className="text-xs">Fade out <TextInput aria-label="Fade out" type="number" min={0} max={6} step={0.1} value={fadeOut} onChange={(event) => setFadeOut(Number(event.target.value))} className="mt-1 w-20" /></label>
          </div>
        </div>
        <p className="mt-2 text-xs text-muted">Trim {start}s–{end}s. Playback speed is {speed}×. Export mixes the music file under the clip with the volume and fades you set. Server ffmpeg runs only when you export.</p>
      </section>
      <p className="sr-only">{title}</p>
    </div>
  );
}
