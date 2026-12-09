"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowUp, Download, MoreVertical, Share2, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { Select } from "@/components/ui/select";
import { Composer, ComposerField } from "@/components/ui/bits";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Menu, MenuContent, MenuItem, MenuTrigger } from "@/components/ui/menu";
import { StudioHero } from "@/components/studios/hero";
import { IMAGE_FRAMES } from "@/lib/studio/frames";

type ImageItem = { id: string; title: string; preview: string | null; sample: boolean };

export function ImageStudio({ prompt = "", items: initialItems }: { prompt?: string; items: ImageItem[] }) {
  const router = useRouter();
  const [text, setText] = useState(prompt);
  const [ratio, setRatio] = useState("1:1");
  const [count, setCount] = useState(1);
  const [style, setStyle] = useState("photo");
  const [seed, setSeed] = useState("");
  const [error, setError] = useState<{ message: string; code?: string } | null>(null);
  const [pending, setPending] = useState(false);
  const [items, setItems] = useState(initialItems);
  const [hasRealImages, setHasRealImages] = useState(initialItems.length > 0);
  const [deleteTarget, setDeleteTarget] = useState<ImageItem | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [actionNotice, setActionNotice] = useState<{ message: string; error: boolean } | null>(null);
  const [status, setStatus] = useState("");
  const [stop, setStop] = useState<AbortController | null>(null);
  const ratioClass = ratio === "16:9" ? "aspect-video" : ratio === "9:16" ? "aspect-[9/16]" : ratio === "4:3" ? "aspect-[4/3]" : "aspect-square";

  useEffect(() => {
    setItems(initialItems);
    if (initialItems.length) setHasRealImages(true);
  }, [initialItems]);

  async function generate() {
    const controller = new AbortController();
    setStop(controller);
    setPending(true);
    setError(null);
    setStatus("Reading the prompt");
    try {
      const response = await fetch("/api/images", {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "text/event-stream" },
        body: JSON.stringify({ prompt: text, ratio, count, stream: true, style, seed: seed ? Number(seed) : undefined }),
        signal: controller.signal,
      });
      if (!response.ok || !response.body) {
        const body = await response.json().catch(() => ({}));
        setError({ message: body.detail || body.error || "No image model is connected.", code: body.code });
        return;
      }
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let href = "";
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const chunks = buffer.split("\n\n");
        buffer = chunks.pop() ?? "";
        for (const chunk of chunks) {
          const line = chunk.split("\n").find((item) => item.startsWith("data:"));
          if (!line) continue;
          const event = JSON.parse(line.slice(5).trim()) as { type?: string; message?: string; title?: string; detail?: string; code?: string; item?: { href?: string } };
          if (event.type === "status" && event.message) setStatus(event.message);
          if (event.type === "result" && event.item?.href) href = event.item.href;
          if (event.type === "error") {
            setError({ message: event.detail || event.title || "The image did not come back.", code: event.code });
            return;
          }
        }
      }
      if (href) {
        router.push(href);
        router.refresh();
      }
    } catch (err) {
      if (err instanceof Error && err.name === "AbortError") setStatus("Cancelled");
      else setError({ message: err instanceof Error ? err.message : "The image request could not reach KibotAI. Check your connection, then retry." });
    } finally {
      setPending(false);
      setStop(null);
    }
  }

  async function shareImage(item: ImageItem) {
    const url = new URL(`/images/${encodeURIComponent(item.id)}`, window.location.origin).toString();
    try {
      if (navigator.share) {
        await navigator.share({ title: item.title, url });
      } else if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(url);
        setActionNotice({ message: "Image link copied.", error: false });
      } else {
        throw new Error("Sharing is unavailable in this browser.");
      }
    } catch (shareError) {
      if (shareError instanceof DOMException && shareError.name === "AbortError") return;
      setActionNotice({ message: shareError instanceof Error ? shareError.message : "Could not share this image.", error: true });
    }
  }

  async function deleteImage() {
    const target = deleteTarget;
    if (!target || target.sample) return;
    setDeleting(true);
    setActionNotice(null);
    try {
      const response = await fetch(`/api/library/${encodeURIComponent(target.id)}`, { method: "DELETE" });
      const body: { error?: string } | null = await response.json().catch(() => null);
      if (!response.ok) throw new Error(body?.error || "Could not delete this image.");
      setItems((current) => current.filter((item) => item.id !== target.id));
      setDeleteTarget(null);
      setActionNotice({ message: "Image deleted.", error: false });
      router.refresh();
    } catch (deleteError) {
      setActionNotice({ message: deleteError instanceof Error ? deleteError.message : "Could not delete this image.", error: true });
    } finally {
      setDeleting(false);
    }
  }

  const galleryItems = items.length
    ? items
    : hasRealImages
      ? []
      : IMAGE_FRAMES.map((preview) => ({ id: preview, title: "Sample", preview, sample: true }));

  return (
    <div className="pb-10">
      <StudioHero scene="image" title="Image Studio" subtitle="Create images that stop the scroll.">
      <form onSubmit={(event) => { event.preventDefault(); void generate(); }}>
        <Composer className="p-2">
        <label className="sr-only" htmlFor="image-prompt">Image prompt</label>
        <ComposerField id="image-prompt" value={text} onChange={(event) => setText(event.target.value)} placeholder="Describe the image" />
        <div className="flex items-center gap-2 px-2 pb-1">
          <Select label="Ratio" shape="pill" value={ratio} onValueChange={setRatio} options={["1:1", "16:9", "9:16", "4:3"].map((item) => ({ value: item, label: item }))} />
          <Select label="Count" shape="pill" value={String(count)} onValueChange={(value) => setCount(Number(value))} options={[1, 2, 4].map((item) => ({ value: String(item), label: String(item) }))} />
          <Select label="Style" shape="pill" value={style} onValueChange={setStyle} options={["photo", "illustration", "poster", "logo", "product"].map((item) => ({ value: item, label: item }))} />
          <input aria-label="Seed" value={seed} onChange={(event) => setSeed(event.target.value.replace(/[^\d]/g, "").slice(0, 8))} placeholder="Seed" className="h-10 w-24 rounded-full border border-line bg-surface px-3 text-sm" />
          <span className="ml-auto" />
          {pending ? <button type="button" className="inline-flex h-11 items-center rounded-full bg-ink px-4 text-sm text-white" onClick={() => stop?.abort()}>Cancel</button> : <button type="submit" className="inline-flex h-11 w-11 items-center justify-center rounded-full bg-danger text-white" aria-label="Generate"><ArrowUp className="h-4 w-4" /></button>}
        </div>
        </Composer>
      </form>
      </StudioHero>
      {pending ? (
        <div className={`relative mx-auto mt-6 max-w-3xl overflow-hidden rounded-[24px] border border-line ${ratioClass}`} role="status" aria-live="polite">
          <div className="gen-shimmer absolute inset-0" />
          <p className="relative px-4 py-6 text-sm font-medium">{status || "Working"}</p>
        </div>
      ) : null}
      {error ? <p className="mx-auto mt-4 max-w-3xl rounded-2xl bg-info px-4 py-3 text-sm text-info-ink" role="status">{error.message}{error.code === "invalid_key" || error.code === "no_image_model" ? <> <Link href="/settings/keys" className="font-medium underline">Open API keys</Link></> : null}</p> : null}
      <div className="mt-8 grid gap-4 sm:grid-cols-2">
        <Link href={items[0] ? `/images/${items[0].id}/edit` : "/images"} className="rounded-[24px] border border-line bg-surface p-5"><h2 className="font-medium">Editor</h2><p className="text-sm text-muted">Transform a photo</p></Link>
        <div className="rounded-[24px] border border-line bg-surface p-5"><h2 className="font-medium">Templates</h2><div className="mt-2 flex flex-wrap gap-2">{["Folded linen still life", "Harbor window at dawn", "Button study on oak"].map((template) => <button type="button" key={template} className="h-10 rounded-full bg-sidebar px-3 text-sm" onClick={() => setText(template)}>{template}</button>)}</div></div>
      </div>
      <div className="mt-8 grid grid-cols-2 gap-3 md:grid-cols-4">
        {actionNotice && !deleteTarget ? <p className={`col-span-full text-sm ${actionNotice.error ? "text-danger" : "text-muted"}`} role={actionNotice.error ? "alert" : "status"}>{actionNotice.message}</p> : null}
        {hasRealImages && !items.length ? <p className="col-span-full text-sm text-muted">No images yet.</p> : null}
        {galleryItems.map((item, index) => (
          <article key={item.id} className="group relative overflow-hidden rounded-2xl bg-sidebar">
            <Link href={hasRealImages ? `/images/${item.id}` : "/images"}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={item.preview && !item.preview.endsWith(".svg") ? item.preview : IMAGE_FRAMES[index % IMAGE_FRAMES.length]} alt={item.title} className="aspect-square w-full object-cover" />
            </Link>
            {hasRealImages ? (
              <>
                <Menu>
                  <MenuTrigger
                    aria-label={`Actions for ${item.title}`}
                    className="absolute right-2 top-2 z-10 inline-flex h-9 w-9 items-center justify-center rounded-full bg-white/95 text-ink shadow hover:bg-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
                  >
                    <MoreVertical className="h-4 w-4" aria-hidden />
                  </MenuTrigger>
                  <MenuContent align="end">
                    {item.preview ? (
                      <MenuItem asChild>
                        <a
                          href={item.preview.startsWith("/api/media/") ? `/api/media/${encodeURIComponent(item.id)}` : item.preview}
                          download
                        >
                          <Download className="h-4 w-4" aria-hidden />
                          <span>Download</span>
                        </a>
                      </MenuItem>
                    ) : (
                      <MenuItem disabled>
                        <Download className="h-4 w-4" aria-hidden />
                        <span>Download</span>
                      </MenuItem>
                    )}
                    <MenuItem onSelect={() => void shareImage(item)}>
                      <Share2 className="h-4 w-4" aria-hidden />
                      <span>Share</span>
                    </MenuItem>
                    <MenuItem
                      disabled={item.sample}
                      className="text-danger data-[highlighted]:text-danger"
                      onSelect={() => { setActionNotice(null); setDeleteTarget(item); }}
                    >
                      <Trash2 className="h-4 w-4" aria-hidden />
                      <span>Delete</span>
                    </MenuItem>
                  </MenuContent>
                </Menu>
                <Link href={`/images/${item.id}/edit`} className="absolute bottom-2 right-2 rounded-full bg-black/80 px-3 py-2 text-xs text-white">Edit</Link>
              </>
            ) : null}
          </article>
        ))}
      </div>
      <Dialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (deleting) return;
          if (!open) {
            setDeleteTarget(null);
            setActionNotice(null);
          }
        }}
      >
        <DialogContent className="w-[min(460px,calc(100vw-24px))] p-6" hideClose={deleting}>
          <DialogTitle className="pr-10 text-lg font-medium">Delete this image?</DialogTitle>
          <DialogDescription className="mt-3 text-sm text-muted">
            “{deleteTarget?.title}” and its stored image file will be deleted. This cannot be undone.
          </DialogDescription>
          {actionNotice?.error ? <p className="mt-3 text-sm text-danger" role="alert">{actionNotice.message}</p> : null}
          <div className="mt-6 flex justify-end gap-2">
            <Button variant="secondary" disabled={deleting} onClick={() => setDeleteTarget(null)}>Cancel</Button>
            <Button variant="danger" disabled={deleting} onClick={() => void deleteImage()}>{deleting ? "Deleting…" : "Delete image"}</Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
