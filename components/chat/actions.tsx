"use client";

import { useState } from "react";
import { Check, Copy, Download, FileText, MoreHorizontal, RefreshCw, Reply, Share2, Smile, ThumbsDown, ThumbsUp, Volume2, Pencil, X } from "lucide-react";
import { Badge } from "@/components/ui/bits";
import { Button } from "@/components/ui/button";
import { Menu, MenuContent, MenuItem, MenuTrigger, Pop, PopContent, PopTrigger, Tip, TipContent, TipTrigger } from "@/components/ui/menu";
import { FileCard } from "@/components/chat/file-card";
import { REACTION_EMOJIS } from "@/lib/chat/reply";

export type ReplyFile = { name: string; href: string; mime: string };

function whenLabel(iso?: string) {
  const date = iso ? new Date(iso) : new Date();
  const time = date.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  const today = new Date().toDateString() === date.toDateString();
  return today ? `Today at ${time}` : `${date.toLocaleDateString([], { month: "short", day: "numeric" })} at ${time}`;
}

function IconButton({ label, onClick, children }: { label: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <Tip>
      <TipTrigger asChild>
        <button type="button" aria-label={label} onClick={onClick} className="inline-flex h-8 w-8 items-center justify-center rounded-full text-muted hover:bg-sidebar hover:text-ink">
          {children}
        </button>
      </TipTrigger>
      <TipContent>{label}</TipContent>
    </Tip>
  );
}

export function ReplyActions({
  content,
  role,
  model,
  skills = [],
  createdAt,
  latest,
  onRetry,
  onEdit,
  onReply,
  reactions = [],
  onReact,
}: {
  content: string;
  role: "user" | "assistant";
  model?: string | null;
  skills?: { id: string; title: string }[];
  createdAt?: string;
  latest?: boolean;
  onRetry?: () => void;
  onEdit?: () => void;
  onReply?: () => void;
  reactions?: string[];
  onReact?: (emoji: string) => void;
}) {
  const [copied, setCopied] = useState(false);
  const [vote, setVote] = useState<"up" | "down" | null>(null);
  const [file, setFile] = useState<ReplyFile | null>(null);
  const stamp = whenLabel(createdAt);

  async function copy() {
    await navigator.clipboard.writeText(content);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1600);
  }

  async function share() {
    const url = window.location.href;
    if (navigator.share) {
      await navigator.share({ title: "KibotAI", text: content.slice(0, 240), url }).catch(() => undefined);
      return;
    }
    await navigator.clipboard.writeText(url);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1600);
  }

  function aloud() {
    const utter = new SpeechSynthesisUtterance(content.slice(0, 1500));
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(utter);
  }

  async function saveLibrary() {
    await fetch("/api/library", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ title: content.slice(0, 72), kind: "note", body: content }) }).catch(() => undefined);
  }

  async function exportFile(format: "docx" | "pdf") {
    const response = await fetch("/api/files", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ content, format }) });
    const body = await response.json();
    if (response.ok && body.href) setFile({ name: body.name, href: body.href, mime: body.mime });
  }

  return (
    <div className="mt-2">
      <div className={latest ? "" : "opacity-100 md:opacity-0 md:group-hover:opacity-100 md:focus-within:opacity-100"}>
      <div className="mb-1 flex flex-wrap items-center gap-1">
        {model ? <Badge>{model}</Badge> : null}
        {skills.map((skill) => <Badge key={skill.id} tone="info">{skill.title}</Badge>)}
      </div>
      <div className="flex flex-wrap items-center">
        <IconButton label={copied ? "Copied" : "Copy"} onClick={() => void copy()}>{copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}</IconButton>
        <IconButton label="Share" onClick={() => void share()}><Share2 className="h-4 w-4" /></IconButton>
        {role === "assistant" && onRetry ? <IconButton label="Try again" onClick={onRetry}><RefreshCw className="h-4 w-4" /></IconButton> : null}
        {role === "assistant" ? (
          <>
            <IconButton label="Like" onClick={() => setVote(vote === "up" ? null : "up")}><ThumbsUp className={`h-4 w-4 ${vote === "up" ? "text-emerald" : ""}`} /></IconButton>
            <IconButton label="Dislike" onClick={() => setVote(vote === "down" ? null : "down")}><ThumbsDown className={`h-4 w-4 ${vote === "down" ? "text-danger" : ""}`} /></IconButton>
            <IconButton label="Read aloud" onClick={aloud}><Volume2 className="h-4 w-4" /></IconButton>
            <IconButton label="Export to Doc" onClick={() => void exportFile("docx")}><FileText className="h-4 w-4" /></IconButton>
            <IconButton label="Export to PDF" onClick={() => void exportFile("pdf")}><Download className="h-4 w-4" /></IconButton>
          </>
        ) : null}
        {role === "user" && onEdit ? <IconButton label="Edit and resend" onClick={onEdit}><Pencil className="h-4 w-4" /></IconButton> : null}
        {onReact ? (
          <Pop>
            <Tip>
              <TipTrigger asChild>
                <PopTrigger aria-label="React" className="inline-flex h-8 w-8 items-center justify-center rounded-full text-muted hover:bg-sidebar hover:text-ink">
                  <Smile className="h-4 w-4" />
                </PopTrigger>
              </TipTrigger>
              <TipContent>React</TipContent>
            </Tip>
            <PopContent className="flex gap-1 p-2">
              {REACTION_EMOJIS.map((emoji) => (
                <button key={emoji} type="button" aria-label={`React ${emoji}`} aria-pressed={reactions.includes(emoji)} className={`rounded-full px-1.5 py-1 text-base hover:bg-sidebar ${reactions.includes(emoji) ? "bg-emerald/15" : ""}`} onClick={() => onReact(emoji)}>
                  {emoji}
                </button>
              ))}
            </PopContent>
          </Pop>
        ) : null}
        {onReply ? <IconButton label="Reply" onClick={onReply}><Reply className="h-4 w-4" /></IconButton> : null}
        <Menu>
          <Tip>
            <TipTrigger asChild>
              <MenuTrigger aria-label="More" className="inline-flex h-8 w-8 items-center justify-center rounded-full text-muted hover:bg-sidebar hover:text-ink">
                <MoreHorizontal className="h-4 w-4" />
              </MenuTrigger>
            </TipTrigger>
            <TipContent>More</TipContent>
          </Tip>
          <MenuContent align="start">
            <MenuItem disabled>{stamp}</MenuItem>
            <MenuItem onSelect={() => void copy()}>Copy</MenuItem>
            <MenuItem onSelect={() => void share()}>Share</MenuItem>
            <MenuItem onSelect={() => void saveLibrary()}>Save to Library</MenuItem>
            {model ? <MenuItem disabled>{model}</MenuItem> : null}
          </MenuContent>
        </Menu>
      </div>
      </div>
      {reactions.length ? (
        <div className="mt-1 flex flex-wrap gap-1">
          {reactions.map((emoji) => (
            <button key={emoji} type="button" className="rounded-full bg-sidebar px-2 py-0.5 text-sm" aria-label={`Remove ${emoji}`} onClick={() => onReact?.(emoji)}>{emoji}</button>
          ))}
        </div>
      ) : null}
      {file ? <FileCard name={file.name} href={file.href} mime={file.mime} /> : null}
    </div>
  );
}

export function ReplyChip({ prefix, label, onCancel }: { prefix: string; label: string; onCancel: () => void }) {
  return (
    <div className="mb-2 flex items-center gap-2 rounded-2xl bg-sidebar px-3 py-2 text-sm">
      <span className="min-w-0 flex-1 truncate text-muted">{prefix}: {label}</span>
      <button type="button" aria-label="Cancel reply" onClick={onCancel} className="inline-flex h-7 w-7 items-center justify-center rounded-full text-muted hover:bg-surface hover:text-ink">
        <X className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}

export function QuoteBlock({ text, onOpen }: { text: string; onOpen: () => void }) {
  if (!text) return null;
  return (
    <button type="button" onClick={onOpen} className="mb-2 block max-w-full truncate rounded-xl border-l-2 border-emerald bg-sidebar px-3 py-1.5 text-left text-xs text-muted hover:text-ink">
      {text}
    </button>
  );
}

export function SelectionMenu({ x, y, onAsk, onReply }: { x: number; y: number; onAsk: () => void; onReply: () => void }) {
  return (
    <div role="menu" className="fixed z-[70] flex gap-1 rounded-full border border-line bg-surface p-1 shadow-[var(--shadow-pop)]" style={{ left: Math.max(8, x), top: y + 8 }}>
      <Button type="button" size="sm" variant="secondary" onClick={onAsk}>Ask about this</Button>
      <Button type="button" size="sm" variant="secondary" onClick={onReply}>Reply to selection</Button>
    </div>
  );
}
