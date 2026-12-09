"use client";

import { useState } from "react";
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
  const [quality, setQuality] = useState("480P");
  const [audio, setAudio] = useState(true);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const estimate = videoTokenEstimate(seconds, quality, audio);
  const left = Math.max(0, allowance - used);

  async function generate() {
    setPending(true);
    setError("");
    const response = await fetch("/api/videos", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ prompt: text, seconds, quality, audio, ratio: "16:9" }),
    });
    const body = await response.json();
    setPending(false);
    if (!response.ok) {
      setError(body.error || "Add a key that supports video.");
      return;
    }
    router.push(body.href);
  }

  return (
    <div className="pb-8">
      <StudioHero scene="video" title="Video Studio" subtitle="Just type what you imagine, and the video makes itself.">
      <form onSubmit={(event) => { event.preventDefault(); void generate(); }}>
        <Composer className="p-3">
        <label className="sr-only" htmlFor="video-prompt">Video prompt</label>
        <ComposerField id="video-prompt" value={text} onChange={(event) => setText(event.target.value)} placeholder="Describe the clip" />
        <div className="mt-2 flex flex-wrap items-center gap-2 text-sm">
          <Select label="Duration" shape="pill" value={String(seconds)} onValueChange={(value) => setSeconds(Number(value))} options={[{ value: "5", label: "5s" }, { value: "8", label: "8s" }]} />
          <Select label="Quality" shape="pill" value={quality} onValueChange={setQuality} options={["480P", "720P"].map((item) => ({ value: item, label: item }))} />
          <span className="inline-flex items-center gap-2 text-sm">Audio <Toggle checked={audio} onCheckedChange={setAudio} label="Audio" /></span>
          <Button type="submit" variant="emerald" className="ml-auto" disabled={pending}>{pending ? "Rendering…" : "Send"}</Button>
        </div>
        </Composer>
      </form>
      </StudioHero>
      <p className="mx-auto mt-3 max-w-3xl text-sm text-muted">This video uses about {formatTokens(estimate)} tokens. {formatTokens(left)} of {formatTokens(allowance)} left.</p>
      {error ? <p className="mx-auto mt-4 max-w-3xl rounded-2xl bg-info px-4 py-3 text-sm text-info-ink" role="status">{error}</p> : null}
    </div>
  );
}
