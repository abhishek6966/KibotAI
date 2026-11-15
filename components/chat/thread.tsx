"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowDown, Send, Square } from "lucide-react";
import type { ChatMessageView } from "@/lib/types";
import { Generating, MessageBody, UserBubble } from "@/components/chat/messages";
import { FileCard } from "@/components/chat/file-card";
import { QuoteBlock, ReplyActions, ReplyChip, SelectionMenu } from "@/components/chat/actions";
import { Mascot } from "@/components/mascot/mascot";
import { defaultMascot } from "@/lib/mascot";
import { ModelPicker, useSelection } from "@/components/models/model-picker";
import { isComposingEnter, readEventStream } from "@/lib/client";
import { SkillChips, skillPrefHeader } from "@/components/skills/chips";
import { Composer, ComposerField } from "@/components/ui/bits";
import { useRouter } from "next/navigation";
import { firstLine, toggleReaction } from "@/lib/chat/reply";
import { cn } from "@/lib/utils";
import { explainSendFailure, type SendFailure } from "@/lib/agents/send-error";
import { SendFailureCard } from "@/components/chat/send-failure-card";

type ReplyDraft = { messageId: string; quote: string; prefix: "Replying to" | "Asking about" };
type SelectionAsk = { messageId: string; text: string; x: number; y: number };

export function ChatThread({ conversationId, title, initial }: { conversationId: string; title: string; initial: ChatMessageView[] }) {
  const router = useRouter();
  const { selection, apply } = useSelection();
  const [messages, setMessages] = useState(initial);
  const [chatTitle, setChatTitle] = useState(title);
  const [text, setText] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<SendFailure | null>(null);
  const [generatingLabel, setGeneratingLabel] = useState("Thinking...");
  const [open, setOpen] = useState(false);
  const [stop, setStop] = useState<AbortController | null>(null);
  const [skills, setSkills] = useState<{ id: string; title: string }[]>([]);
  const [reply, setReply] = useState<ReplyDraft | null>(null);
  const [selectionAsk, setSelectionAsk] = useState<SelectionAsk | null>(null);
  const [flash, setFlash] = useState<string | null>(null);
  const [editingMessageId, setEditingMessageId] = useState<string | null>(null);
  const [editText, setEditText] = useState("");
  const messagesRef = useRef<HTMLDivElement>(null);
  const followLatest = useRef(true);
  const [showLatestButton, setShowLatestButton] = useState(false);

  function updateScrollPosition() {
    const element = messagesRef.current;
    if (!element) return;
    const atBottom = element.scrollHeight - element.scrollTop - element.clientHeight <= 48;
    followLatest.current = atBottom;
    setShowLatestButton(!atBottom);
  }

  function scrollToLatest() {
    const element = messagesRef.current;
    if (!element) return;
    followLatest.current = true;
    element.scrollTop = element.scrollHeight;
    setShowLatestButton(false);
  }

  useEffect(() => {
    const element = messagesRef.current;
    if (!element) return;
    if (followLatest.current) element.scrollTop = element.scrollHeight;
    updateScrollPosition();
  }, [messages]);

  function jump(id: string) {
    document.getElementById(`msg-${id}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
    setFlash(id);
    window.setTimeout(() => setFlash((current) => (current === id ? null : current)), 1600);
  }

  function focusComposer() {
    window.setTimeout(() => document.getElementById("thread-prompt")?.focus(), 0);
  }

  async function react(messageId: string, emoji: string) {
    setMessages((current) => current.map((item) => (item.id === messageId ? { ...item, reactions: toggleReaction(item.reactions ?? [], emoji) } : item)));
    if (messageId.startsWith("local-")) return;
    const response = await fetch(`/api/messages/${messageId}/reactions`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ emoji }),
    });
    const body = (await response.json()) as { reactions?: string[] };
    if (response.ok && body.reactions) {
      setMessages((current) => current.map((item) => (item.id === messageId ? { ...item, reactions: body.reactions } : item)));
    }
  }

  async function submit(override?: string, editMessageId?: string) {
    const content = (override ?? text).trim();
    if (!content || pending) return;
    const editedMessage = editMessageId ? messages.find((item) => item.id === editMessageId && item.role === "user") : undefined;
    if (editMessageId && !editedMessage) return;
    const draft = override ? null : reply;
    const controller = new AbortController();
    followLatest.current = true;
    setStop(controller);
    if (!editMessageId) setText("");
    setReply(null);
    setSelectionAsk(null);
    setPending(true);
    setError(null);
    setGeneratingLabel("Thinking...");
    const userMessage: ChatMessageView = editedMessage
      ? { ...editedMessage, content }
      : { id: `local-${Date.now()}`, role: "user", content, replyToId: draft?.messageId, quote: draft?.quote ?? "" };
    const assistant: ChatMessageView = { id: `local-a-${Date.now()}`, role: "assistant", content: "" };
    setMessages((current) => {
      if (!editMessageId) return [...current, userMessage, assistant];
      const index = current.findIndex((item) => item.id === editMessageId);
      return index < 0 ? current : [...current.slice(0, index), userMessage, assistant];
    });
    try {
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...skillPrefHeader() },
        body: JSON.stringify({
          conversationId,
          content,
          editMessageId,
          modelRef: selection.mode === "auto" ? "auto" : selection.refs[0],
          replyToId: draft?.messageId,
          quote: draft?.quote,
        }),
        signal: controller.signal,
      });
      let acc = "";
      let streamError = false;
      if (!response.ok) {
        const body = await response.json().catch(() => ({ error: "Could not send." }));
        streamError = true;
        setError(explainSendFailure(response.status, body));
        setMessages((current) => current.filter((item) => item.id !== assistant.id));
      } else {
        await readEventStream(response, (event) => {
          if (event.type === "ready" && typeof event.title === "string") setChatTitle(event.title);
          if (event.type === "delta" && typeof event.text === "string") {
            acc += event.text;
            const next = acc;
            setMessages((current) => current.map((item) => (item.id === assistant.id ? { ...item, content: next } : item)));
          }
          if (event.type === "image" && typeof event.url === "string") {
            setMessages((current) => current.map((item) => (item.id === assistant.id ? {
              ...item,
              attachments: [{
                preview: event.url as string,
                mime: typeof event.mime === "string" ? event.mime : "image/png",
                name: typeof event.name === "string" ? event.name : undefined,
                href: typeof event.href === "string" ? event.href : undefined,
              }],
            } : item)));
          }
          if (event.type === "file") {
            setMessages((current) => current.map((item) => (item.id === assistant.id ? { ...item, attachments: [...(item.attachments ?? []), { name: String(event.name), href: String(event.href), mime: String(event.mime) }] } : item)));
          }
          if (event.type === "model") {
            setMessages((current) => current.map((item) => (item.id === assistant.id ? { ...item, provider: String(event.provider), modelId: String(event.modelId) } : item)));
          }
          if (event.type === "skills" && Array.isArray(event.skills)) {
            const chips = event.skills as { id: string; title: string }[];
            setSkills(chips);
            setMessages((current) => current.map((item) => (item.id === assistant.id ? { ...item, skills: chips } : item)));
          }
          if (event.type === "fallback") setGeneratingLabel("Switching...");
          if (event.type === "done") {
            const userMessageId = typeof event.userMessageId === "string" ? event.userMessageId : "";
            const assistantMessageId = typeof event.assistantMessageId === "string" ? event.assistantMessageId : "";
            setMessages((current) => current.map((item) => {
              if (item.id === userMessage.id && userMessageId) return { ...item, id: userMessageId };
              if (item.id === assistant.id && assistantMessageId) return { ...item, id: assistantMessageId };
              return item;
            }));
          }
          if (event.type === "error") {
            streamError = true;
            setError(explainSendFailure(0, {
              error: String(event.message ?? "The model failed."),
              code: typeof event.code === "string" ? event.code : undefined,
              title: typeof event.title === "string" ? event.title : undefined,
              detail: typeof event.detail === "string" ? event.detail : undefined,
            }));
            setMessages((current) => current.filter((item) => item.id !== assistant.id));
          }
        });
      }
      if (editMessageId && !streamError) setEditingMessageId(null);
      router.refresh();
    } catch (err) {
      setMessages((current) => current.filter((item) => item.id !== assistant.id));
      if (err instanceof Error && err.name === "AbortError") {
        setError({ code: "stopped", title: "Stopped", detail: "You can retry this message when ready.", settings: false });
      } else {
        setError(explainSendFailure(0, { error: err instanceof Error ? err.message : "Could not send." }));
      }
    } finally {
      setPending(false);
      setStop(null);
    }
  }

  return (
    <div className="mx-auto flex h-full min-h-0 w-full max-w-3xl flex-col px-4">
      <header className="flex items-center gap-3 pt-4">
        <Mascot config={defaultMascot(2)} state={pending ? "talking" : error ? "error" : "idle"} size={48} label="KibotAI" />
        <div className="min-w-0">
          <p className="flex min-w-0 items-center gap-1 font-medium">
            <span className="shrink-0">KibotAI</span>
            <span aria-hidden className="shrink-0 text-muted">·</span>
            <span className="truncate text-muted" title={chatTitle}>{chatTitle}</span>
          </p>
          <p className="text-xs text-muted">{pending ? "Talking" : "Ready"}</p>
        </div>
      </header>
      <div className="relative min-h-0 flex-1">
        <div ref={messagesRef} onScroll={updateScrollPosition} className="h-full min-h-0 space-y-4 overflow-auto py-8">
          {messages.map((message, index) => {
            const latest = index === messages.length - 1;
            const files = message.attachments?.filter((file) => file.href && file.name) ?? [];
            const shell = cn("group rounded-2xl px-1 transition-shadow", flash === message.id && "bg-emerald/10 ring-2 ring-emerald");
            const pick = (selected: string, rect: DOMRect) => setSelectionAsk({ messageId: message.id, text: selected, x: rect.left, y: rect.bottom });
            if (message.role === "user") {
              return (
                <div key={message.id} id={`msg-${message.id}`} className={shell}>
                  {message.replyToId && message.quote ? <div className="ml-auto max-w-[min(560px,90%)]"><QuoteBlock text={firstLine(message.quote)} onOpen={() => jump(message.replyToId || "")} /></div> : null}
                  {editingMessageId === message.id ? (
                    <div className="ml-auto max-w-[min(560px,90%)] rounded-3xl bg-ink px-4 py-3 text-white dark:bg-white dark:text-ink">
                      <textarea
                        autoFocus
                        aria-label="Edit message"
                        value={editText}
                        onChange={(event) => setEditText(event.target.value)}
                        onKeyDown={(event) => {
                          if (event.key === "Enter" && !event.shiftKey && !isComposingEnter(event)) {
                            event.preventDefault();
                            void submit(editText, message.id);
                          }
                        }}
                        className="min-h-12 w-full resize-y bg-transparent text-sm outline-none placeholder:text-white/60 dark:placeholder:text-muted"
                      />
                      <div className="mt-2 flex justify-end gap-2">
                        <button type="button" className="rounded-full px-3 py-1.5 text-sm text-white/80 hover:bg-white/10 dark:text-muted dark:hover:bg-black/5" disabled={pending} onClick={() => setEditingMessageId(null)}>Cancel</button>
                        <button type="button" className="rounded-full bg-emerald px-3 py-1.5 text-sm text-white disabled:opacity-50" disabled={pending || !editText.trim()} onClick={() => void submit(editText, message.id)}>Save &amp; resend</button>
                      </div>
                    </div>
                  ) : (
                    <>
                      <UserBubble content={message.content} onTextSelect={pick} />
                      <ReplyActions
                        role="user"
                        content={message.content}
                        createdAt={message.createdAt}
                        latest={latest}
                        reactions={message.reactions}
                        onEdit={() => { setEditingMessageId(message.id); setEditText(message.content); }}
                        onReply={() => { setReply({ messageId: message.id, quote: message.content, prefix: "Replying to" }); focusComposer(); }}
                        onReact={(emoji) => void react(message.id, emoji)}
                      />
                    </>
                  )}
                </div>
              );
            }
            return (
              <article key={message.id} id={`msg-${message.id}`} className={cn(shell, "max-w-[680px]")} aria-live="polite">
                {message.replyToId && message.quote ? <QuoteBlock text={firstLine(message.quote)} onOpen={() => jump(message.replyToId || "")} /> : null}
                {message.attachments?.map((file) => file.preview ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img key={file.preview} src={file.preview} alt="" className="mb-3 max-h-80 rounded-2xl" />
                ) : null)}
                {files.map((file) => <FileCard key={file.href} name={file.name || "File"} href={file.href || ""} mime={file.mime || ""} />)}
                {message.content ? <MessageBody content={message.content} onTextSelect={pick} /> : pending && latest ? <Generating label={generatingLabel} /> : null}
                {message.content ? (
                  <ReplyActions
                    role="assistant"
                    content={message.content}
                    model={message.modelId ? `${message.provider ?? ""}/${message.modelId}`.replace(/^\//, "") : null}
                    skills={message.skills}
                    createdAt={message.createdAt}
                    latest={latest}
                    reactions={message.reactions}
                    onRetry={() => { const last = [...messages].reverse().find((item) => item.role === "user"); if (last) void submit(last.content); }}
                    onReply={() => { setReply({ messageId: message.id, quote: message.content, prefix: "Replying to" }); focusComposer(); }}
                    onReact={(emoji) => void react(message.id, emoji)}
                  />
                ) : null}
              </article>
            );
          })}
          <SkillChips skills={skills} />
          {error ? (
            <SendFailureCard
              failure={error}
              disabled={pending}
              onRetry={() => {
                const last = [...messages].reverse().find((item) => item.role === "user");
                if (last) void submit(last.content);
              }}
            />
          ) : null}
        </div>
        {showLatestButton ? (
          <button type="button" className="absolute bottom-3 right-4 z-10 inline-flex h-10 w-10 items-center justify-center rounded-full border border-line bg-surface text-ink shadow-[var(--shadow-pop)] hover:bg-sidebar" aria-label="Scroll to latest message" onClick={scrollToLatest}>
            <ArrowDown className="h-4 w-4" aria-hidden />
          </button>
        ) : null}
      </div>
      <form className="sticky bottom-0" onSubmit={(event) => { event.preventDefault(); void submit(); }}>
        <Composer className="p-2">
          {reply ? <ReplyChip prefix={reply.prefix} label={firstLine(reply.quote)} onCancel={() => setReply(null)} /> : null}
          <div className="flex items-end gap-2">
            <ComposerField id="thread-prompt" value={text} rows={1} onChange={(event) => setText(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter" && !event.shiftKey && !isComposingEnter(event)) { event.preventDefault(); void submit(); } }} placeholder="Message" aria-label="Message" />
            <button type="button" className="mb-1 h-9 rounded-full bg-sidebar px-3 text-sm" onClick={() => setOpen(true)}>{selection.mode === "auto" ? "Auto" : "Models"}</button>
            {pending ? <button type="button" className="mb-1 inline-flex h-11 w-11 items-center justify-center rounded-full bg-ink text-white" aria-label="Stop" onClick={() => stop?.abort()}><Square className="h-4 w-4" /></button> : <button type="submit" className="mb-1 inline-flex h-11 w-11 items-center justify-center rounded-full bg-emerald text-white" aria-label="Send"><Send className="h-4 w-4" /></button>}
          </div>
        </Composer>
      </form>
      <div className="h-4" />
      {selectionAsk ? (
        <SelectionMenu
          x={selectionAsk.x}
          y={selectionAsk.y}
          onAsk={() => { setReply({ messageId: selectionAsk.messageId, quote: selectionAsk.text, prefix: "Asking about" }); setSelectionAsk(null); focusComposer(); }}
          onReply={() => { setReply({ messageId: selectionAsk.messageId, quote: selectionAsk.text, prefix: "Replying to" }); setSelectionAsk(null); focusComposer(); }}
        />
      ) : null}
      <ModelPicker open={open} onOpenChange={setOpen} selection={selection} onApply={apply} />
    </div>
  );
}
