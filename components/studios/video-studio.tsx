"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { formatTokens, videoTokenEstimate } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { Composer, ComposerField, Toggle } from "@/components/ui/bits";
import { StudioHero } from "@/components/studios/hero";

export function VideoStudio({ prompt = "", allowance, used }: { prompt?: string; allowance: number; used: number }) {
  const router = useRouter();
  const [text, setText] = useState(prompt);
  const [seconds, setSeconds] = useState(5);
  const [quality, setQuality] = useState("720P");
  const [ratio, setRatio] = useState("16:9");
  const [audio, setAudio] = useState(true);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const [status, setStatus] = useState("");
  const [availability, setAvailability] = useState<{ providers: string[]; missing: { label: string; why: string }[] } | null>(null);
  const estimate = videoTokenEstimate(seconds, quality, audio);
  const left = Math.max(0, allowance - used);

  useEffect(() => {
    void fetch("/api/videos")
      .then((response) => response.json())
      .then((body) => setAvailability({ providers: body.providers || [], missing: body.missing || [] }))
      .catch(() => setAvailability(null));
  }, []);

  async function generate() {
    setPending(true);
    setError("");
    setStatus("Rendering a real MP4… this can take a minute.");
    const response = await fetch("/api/videos", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ prompt: text, seconds, quality, audio, ratio }),
    });
    const body = await response.json();
    setPending(false);
    if (!response.ok) {
      setStatus("");
      setError(body.error || "No video provider accepted the request. Add an NVIDIA NIM key for Cosmos, a Gemini key with Veo, or a Hugging Face token.");
      return;
    }
    router.push(body.href);
  }

  return (
    <div className="pb-8">
      <StudioHero scene="video" title="Video Studio" subtitle="Describe a clip. KibotAI renders a real MP4, not a slideshow.">
      <form onSubmit={(event) => { event.preventDefault(); void generate(); }}>
        <Composer className="p-3">
        <label className="sr-only" htmlFor="video-prompt">Video prompt</label>
        <ComposerField id="video-prompt" value={text} onChange={(event) => setText(event.target.value)} placeholder="A tracking shot along a rainy neon street at night" />
        <div className="mt-2 flex flex-wrap items-center gap-2 text-sm">
          <Select label="Duration" shape="pill" value={String(seconds)} onValueChange={(value) => setSeconds(Number(value))} options={[{ value: "4", label: "4s" }, { value: "5", label: "5s" }, { value: "8", label: "8s" }]} />
          <Select label="Quality" shape="pill" value={quality} onValueChange={setQuality} options={["720P", "480P"].map((item) => ({ value: item, label: item }))} />
          <Select label="Aspect" shape="pill" value={ratio} onValueChange={setRatio} options={[{ value: "16:9", label: "16:9" }, { value: "9:16", label: "9:16" }, { value: "1:1", label: "1:1" }]} />
          <span className="inline-flex items-center gap-2 text-sm">Audio <Toggle checked={audio} onCheckedChange={setAudio} label="Audio" /></span>
          <Button type="submit" variant="emerald" className="ml-auto" disabled={pending}>{pending ? "Rendering…" : "Generate MP4"}</Button>
        </div>
        </Composer>
      </form>
      </StudioHero>
      <p className="mx-auto mt-3 max-w-3xl text-sm text-muted">This video uses about {formatTokens(estimate)} tokens. {formatTokens(left)} of {formatTokens(allowance)} left. Order: NVIDIA Cosmos 720p, Gemini Veo, Hugging Face LTX/Wan, then Pollinations if it accepts an anonymous call.</p>
      {status ? <p className="mx-auto mt-3 max-w-3xl text-sm text-muted" role="status">{status}</p> : null}
      {error ? <p className="mx-auto mt-4 max-w-3xl rounded-2xl bg-info px-4 py-3 text-sm text-info-ink" role="status">{error}</p> : null}
      {availability?.missing.length ? (
        <p className="mx-auto mt-3 max-w-3xl text-xs text-muted">
          For the best clip, add: {availability.missing.map((item) => `${item.label} (${item.why})`).join(" · ")}.
        </p>
      ) : null}
    </div>
  );
}
