"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { Clapperboard, Columns2, Globe, Image as ImageIcon, Mic, Plus, Presentation, Send } from "lucide-react";
import { brand } from "@/lib/brand";
import { firstName } from "@/lib/utils";
import type { PublicUser } from "@/lib/types";
import { composerShell } from "@/components/ui/styles";
import { InfoBanner, TextInput } from "@/components/ui/bits";
import { enhancePrompt } from "@/lib/prompts/enhance";
import { ModelPicker, useSelection } from "@/components/models/model-picker";
import { isComposingEnter, readEventStream } from "@/lib/client";
import { skillPrefHeader } from "@/components/skills/chips";
import Link from "next/link";

const CHIPS = [
  { href: "/websites", label: "Websites", icon: Globe },
  { href: "/videos", label: "Videos", icon: Clapperboard },
  { href: "/slides", label: "Slides", icon: Presentation },
  { href: "/images", label: "Images", icon: ImageIcon },
  { href: "/compare", label: "Compare", icon: Columns2 },
];

export function HomeChat({ user, hasKeys }: { user: PublicUser; hasKeys: boolean }) {
  const router = useRouter();
  const { selection, apply } = useSelection();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const [files, setFiles] = useState<{ name: string; mime: string; data: string }[]>([]);

  async function submit() {
    const content = text.trim();
    if (!content || pending) return;
    setPending(true);
    setError("");
    try {
      if (selection.mode === "manual" && selection.refs.length > 1) {
        const response = await fetch("/api/compare", {
          method: "POST",
          headers: { "Content-Type": "application/json", ...skillPrefHeader() },
          body: JSON.stringify({ content, modelRefs: selection.refs }),
        });
        let id = "";
        await readEventStream(response, (event) => {
          if (event.type === "ready" && typeof event.conversationId === "string") id = event.conversationId;
        });
        if (id) router.push(`/compare/${id}`);
        return;
      }
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...skillPrefHeader() },
        body: JSON.stringify({ content, modelRef: selection.mode === "auto" ? "auto" : selection.refs[0], attachments: files }),
      });
      let id = "";
      await readEventStream(response, (event) => {
        if (event.type === "ready" && typeof event.conversationId === "string") id = event.conversationId;
      });
      if (id) {
        router.push(`/chat/${id}`);
        router.refresh();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send.");
      setPending(false);
    }
  }

  function dictate() {
    const Speech = (window as unknown as { webkitSpeechRecognition?: new () => { lang: string; onresult: (event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void; start: () => void } }).webkitSpeechRecognition;
    if (!Speech) {
      setError("This browser has no speech recognition. Type instead.");
      return;
    }
    const rec = new Speech();
    rec.lang = "en-US";
    rec.onresult = (event) => setText((current) => `${current} ${event.results[0]?.[0]?.transcript ?? ""}`.trim());
    rec.start();
  }

  return (
    <div className="relative flex min-h-full flex-col items-center justify-center px-4 py-16">
      <div aria-hidden className="pointer-events-none absolute left-1/2 top-[38%] h-[460px] w-[min(760px,92vw)] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[radial-gradient(ellipse_at_center,var(--glow-a),var(--glow-b)_45%,transparent_72%)]" />
      <div className="relative w-full max-w-2xl">
        {!hasKeys ? (
          <div className="mb-8">
            <InfoBanner>
              Add a provider key and {brand.routerName} will sort the real models it can call. Sample projects in the sidebar stay on this machine. <Link href="/settings/keys" className="underline">Add a key</Link>
            </InfoBanner>
          </div>
        ) : null}
        <h1 className="text-balance text-center text-4xl font-medium tracking-tight sm:text-5xl">Hi {firstName(user.name)}, how can I help you today?</h1>
        <form
          className={`${composerShell} mt-8 flex items-end gap-1 rounded-full px-2 py-2`}
          onSubmit={(event) => {
            event.preventDefault();
            void submit();
          }}
        >
          <button type="button" className="inline-flex h-11 w-11 items-center justify-center rounded-full hover:bg-sidebar" aria-label="Add attachment" onClick={() => fileRef.current?.click()}>
            <Plus className="h-4 w-4" />
          </button>
          <input ref={fileRef} type="file" accept="image/*" className="sr-only" onChange={(event) => {
            const file = event.target.files?.[0];
            if (!file) return;
            const reader = new FileReader();
            reader.onload = () => setFiles((current) => [...current, { name: file.name, mime: file.type, data: String(reader.result) }]);
            reader.readAsDataURL(file);
          }} />
          <label className="sr-only" htmlFor="home-prompt">Message</label>
          <TextInput
            id="home-prompt"
            value={text}
            onChange={(event) => setText(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && !event.shiftKey && !isComposingEnter(event)) {
                event.preventDefault();
                void submit();
              }
            }}
            placeholder="Ask anything"
            className="h-11 min-w-0 flex-1 border-0 bg-transparent px-2 shadow-none"
          />
          <button type="button" className="inline-flex h-9 items-center rounded-full bg-sidebar px-3 text-sm" onClick={() => setText((current) => enhancePrompt(current))} disabled={!text.trim()}>Enhance</button>
          <button type="button" className="inline-flex h-9 items-center rounded-full bg-sidebar px-3 text-sm" onClick={() => setOpen(true)}>
            {selection.mode === "auto" ? "Auto" : `${selection.refs.length} models`}
          </button>
          <button type="button" className="inline-flex h-11 w-11 items-center justify-center rounded-full hover:bg-sidebar" aria-label="Dictate" onClick={dictate}>
            <Mic className="h-4 w-4" />
          </button>
          {text.trim() ? (
            <button type="submit" className="inline-flex h-11 w-11 items-center justify-center rounded-full bg-emerald text-white" aria-label="Send" disabled={pending}>
              <Send className="h-4 w-4" />
            </button>
          ) : null}
        </form>
        {files.length ? <p className="mt-2 text-center text-xs text-muted">{files.map((file) => file.name).join(", ")}</p> : null}
        {error ? <p className="mt-3 text-center text-sm text-danger" role="alert">{error}</p> : null}
        <div className="mt-4 flex flex-wrap justify-center gap-2">
          {CHIPS.map((chip) => {
            const Icon = chip.icon;
            return (
              <Link key={chip.href} href={text.trim() ? `${chip.href}?prompt=${encodeURIComponent(text.trim())}` : chip.href} className="inline-flex h-10 items-center gap-2 rounded-full border border-line bg-surface px-3 text-sm hover:bg-sidebar">
                <Icon className="h-4 w-4" aria-hidden /> {chip.label}
              </Link>
            );
          })}
        </div>
      </div>
      <ModelPicker open={open} onOpenChange={setOpen} selection={selection} onApply={apply} />
    </div>
  );
}
