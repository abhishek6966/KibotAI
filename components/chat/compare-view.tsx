"use client";

import { useMemo, useState } from "react";
import { Expand, Send, X } from "lucide-react";
import { ProviderMark } from "@/components/models/provider-mark";
import { Generating, MessageBody, UserBubble } from "@/components/chat/messages";
import { ReplyActions, ReplyChip, SelectionMenu } from "@/components/chat/actions";
import { firstLine, toggleReaction } from "@/lib/chat/reply";
import { ModelPicker, useSelection } from "@/components/models/model-picker";
import { Segmented, TextInput } from "@/components/ui/bits";
import { readEventStream } from "@/lib/client";
import { cn } from "@/lib/utils";
import { explainSendFailure, type SendFailure } from "@/lib/agents/send-error";
import { SendFailureCard } from "@/components/chat/send-failure-card";

type Column = { ref: string; provider: string; modelId: string; name: string; text: string; done: boolean; hidden?: boolean };
type CompareRequest = { content: string; refs: string[]; debate: boolean; quote?: string };
type ConsensusRequest = { prompt: string; columns: { name: string; text: string }[] };
type RetryAction = { kind: "compare"; request: CompareRequest } | { kind: "consensus"; request: ConsensusRequest };

function failureFrom(status: number, value: unknown): SendFailure {
  const body = value && typeof value === "object" ? value as Record<string, unknown> : {};
  return explainSendFailure(status, {
    error: typeof body.error === "string" ? body.error : typeof body.message === "string" ? body.message : undefined,
    code: typeof body.code === "string" ? body.code : undefined,
    title: typeof body.title === "string" ? body.title : undefined,
    detail: typeof body.detail === "string" ? body.detail : undefined,
  });
}

export function CompareView({
  conversationId,
  prompt,
  initial,
  debate,
}: {
  conversationId?: string;
  prompt: string;
  initial: Column[];
  debate?: boolean;
}) {
  const { selection, apply } = useSelection();
  const [mode, setMode] = useState<"compare" | "focus">("compare");
  const [focus, setFocus] = useState(initial[0]?.ref ?? "");
  const [columns, setColumns] = useState<Column[]>(initial);
  const [text, setText] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<SendFailure | null>(null);
  const [retryAction, setRetryAction] = useState<RetryAction | null>(null);
  const [lastRequest, setLastRequest] = useState<CompareRequest | null>(null);
  const [open, setOpen] = useState(false);
  const [debateOn, setDebateOn] = useState(Boolean(debate));
  const [reply, setReply] = useState<{ id: string; quote: string; prefix: "Replying to" | "Asking about" } | null>(null);
  const [reactions, setReactions] = useState<Record<string, string[]>>({});
  const [selectionAsk, setSelectionAsk] = useState<{ id: string; text: string; x: number; y: number } | null>(null);
  const visible = columns.filter((column) => !column.hidden);
  const active = visible.find((column) => column.ref === focus) ?? visible[0];

  async function submit(content: string, retry?: CompareRequest) {
    const requestContent = (retry?.content ?? content).trim();
    const refs = retry?.refs ?? (selection.mode === "manual" && selection.refs.length ? selection.refs : visible.map((column) => column.ref));
    if (!requestContent || !refs.length) {
      setError({ code: "selection", title: "Choose models before sending", detail: "Select at least one model, then try again.", settings: false });
      setRetryAction(null);
      return;
    }
    const request: CompareRequest = {
      content: requestContent,
      refs: [...refs],
      debate: retry?.debate ?? debateOn,
      quote: retry ? retry.quote : reply?.quote,
    };
    setLastRequest(request);
    setRetryAction({ kind: "compare", request });
    setPending(true);
    setError(null);
    setReply(null);
    setSelectionAsk(null);
    setColumns(refs.map((ref) => ({ ref, provider: ref.split(":")[0] ?? "", modelId: ref.split(":").slice(1).join(":"), name: ref, text: "", done: false })));
    try {
      const response = await fetch("/api/compare", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ conversationId, content: request.content, modelRefs: request.refs, debate: request.debate, quote: request.quote }),
      });
      if (!response.ok) {
        const body = await response.json().catch(() => ({ error: "Compare failed." }));
        setError(failureFrom(response.status, body));
        return;
      }
      await readEventStream(response, (event) => {
        if (event.type === "delta" && typeof event.text === "string") {
          const ref = String(event.ref ?? `${event.provider}:${event.modelId}`);
          setColumns((current) => current.map((column) => (column.ref === ref || column.modelId === event.modelId ? { ...column, text: column.text + String(event.text), provider: String(event.provider ?? column.provider), modelId: String(event.modelId ?? column.modelId), name: String(event.name ?? column.name) } : column)));
        }
        if (event.type === "phase") {
          const ref = `${event.provider}:${event.modelId}:${event.phase}`;
          setColumns((current) => {
            if (current.some((column) => column.ref === ref)) return current;
            return [...current, { ref, provider: String(event.provider), modelId: String(event.modelId), name: `${event.phase} · ${event.name}`, text: "", done: false }];
          });
        }
        if (event.type === "model_done") {
          const ref = String(event.ref ?? "");
          setColumns((current) => current.map((column) => (column.ref === ref ? { ...column, done: true } : column)));
        }
        if (event.type === "error") setError(failureFrom(0, event));
      });
    } catch (err) {
      setError(failureFrom(0, { error: err instanceof Error ? err.message : "Compare failed." }));
    } finally {
      setPending(false);
    }
  }

  const avatars = useMemo(() => visible.slice(0, 4), [visible]);

  async function consensus(retry?: ConsensusRequest) {
    const request: ConsensusRequest = retry ?? {
      prompt: lastRequest?.content || prompt || text,
      columns: visible.map((column) => ({ name: column.name, text: column.text })),
    };
    setRetryAction({ kind: "consensus", request });
    setPending(true);
    setError(null);
    try {
      const response = await fetch("/api/compare/consensus", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(request),
      });
      const body = await response.json().catch(() => ({ error: "Could not combine the answers." })) as { text?: string; error?: string };
      if (!response.ok) {
        setError(failureFrom(response.status, body));
        return;
      }
      setColumns((current) => [...current, { ref: "consensus", provider: "openai", modelId: "consensus", name: "Consensus", text: body.text ?? "", done: true }]);
    } catch (err) {
      setError(failureFrom(0, { error: err instanceof Error ? err.message : "Could not combine the answers." }));
    } finally {
      setPending(false);
    }
  }

  function retryFailedAction() {
    if (retryAction?.kind === "compare") void submit(retryAction.request.content, retryAction.request);
    if (retryAction?.kind === "consensus") void consensus(retryAction.request);
  }

  function retryLastCompare() {
    if (lastRequest) void submit(lastRequest.content, lastRequest);
    else void submit(prompt || text);
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex items-center justify-center gap-3 py-4">
        <Segmented label="Compare layout" value={mode} onChange={(id) => setMode(id as "compare" | "focus")} options={[{ id: "compare", label: "Compare" }, { id: "focus", label: "Focus" }]} />
        <button type="button" aria-pressed={debateOn} onClick={() => setDebateOn((value) => !value)} className={cn("rounded-full px-3 py-1.5 text-sm", debateOn ? "bg-ink text-white" : "bg-sidebar")}>Debate</button>
      </div>
      <div className="min-h-0 flex-1 overflow-auto px-4">
        {prompt ? <div id="msg-prompt" className="group mx-auto mb-4 max-w-5xl"><div className="flex justify-end"><UserBubble content={prompt} onTextSelect={(selected, rect) => setSelectionAsk({ id: "prompt", text: selected, x: rect.left, y: rect.bottom })} /></div><ReplyActions role="user" content={prompt} latest={false} reactions={reactions.prompt} onEdit={() => setText(prompt)} onReply={() => setReply({ id: "prompt", quote: prompt, prefix: "Replying to" })} onReact={(emoji) => setReactions((current) => ({ ...current, prompt: toggleReaction(current.prompt ?? [], emoji) }))} /></div> : null}
        {mode === "compare" ? (
          <div className={cn("mx-auto grid max-w-6xl gap-3", visible.length > 1 ? "md:grid-cols-2" : "grid-cols-1")}>
            {visible.map((column) => (
              <section key={column.ref} className="group rounded-3xl border border-line bg-surface p-4" aria-label={column.name}>
                <header className="mb-3 flex items-center gap-2">
                  <ProviderMark provider={column.provider} size={24} />
                  <h2 className="min-w-0 flex-1 truncate text-sm font-medium">{column.name}</h2>
                  <button type="button" aria-label={`Focus ${column.name}`} className="inline-flex h-9 w-9 items-center justify-center rounded-full hover:bg-sidebar" onClick={() => { setFocus(column.ref); setMode("focus"); }}><Expand className="h-4 w-4" /></button>
                  <button type="button" aria-label={`Close ${column.name}`} className="inline-flex h-9 w-9 items-center justify-center rounded-full hover:bg-sidebar" onClick={() => setColumns((current) => current.map((item) => item.ref === column.ref ? { ...item, hidden: true } : item))}><X className="h-4 w-4" /></button>
                </header>
                {column.text ? <MessageBody content={column.text} onTextSelect={(selected, rect) => setSelectionAsk({ id: column.ref, text: selected, x: rect.left, y: rect.bottom })} /> : error && retryAction?.kind === "compare" ? null : <Generating />}
                {column.text && !(error && retryAction?.kind === "compare") ? <ReplyActions role="assistant" content={column.text} model={column.name} latest={column.done} reactions={reactions[column.ref]} onRetry={retryLastCompare} onReply={() => setReply({ id: column.ref, quote: column.text, prefix: "Replying to" })} onReact={(emoji) => setReactions((current) => ({ ...current, [column.ref]: toggleReaction(current[column.ref] ?? [], emoji) }))} /> : null}
              </section>
            ))}
          </div>
        ) : active ? (
          <div className="mx-auto flex max-w-5xl gap-4">
            <article className="group min-w-0 flex-1 rounded-3xl border border-line bg-surface p-6">
              <h2 className="mb-3 text-sm font-medium">{active.name}</h2>
              {active.text ? <MessageBody content={active.text} onTextSelect={(selected, rect) => setSelectionAsk({ id: active.ref, text: selected, x: rect.left, y: rect.bottom })} /> : error && retryAction?.kind === "compare" ? null : <Generating />}
              {active.text && !(error && retryAction?.kind === "compare") ? <ReplyActions role="assistant" content={active.text} model={active.name} latest reactions={reactions[active.ref]} onRetry={retryLastCompare} onReply={() => setReply({ id: active.ref, quote: active.text, prefix: "Replying to" })} onReact={(emoji) => setReactions((current) => ({ ...current, [active.ref]: toggleReaction(current[active.ref] ?? [], emoji) }))} /> : null}
            </article>
            <div className="flex w-16 flex-col gap-2">
              {visible.filter((column) => column.ref !== active.ref).map((column) => (
                <button key={column.ref} type="button" className="rounded-2xl border border-line bg-surface p-2" aria-label={`Show ${column.name}`} onClick={() => setFocus(column.ref)}>
                  <ProviderMark provider={column.provider} />
                </button>
              ))}
            </div>
          </div>
        ) : <p className="text-center text-sm text-muted">Pick models to compare.</p>}
        <div className="mt-4 flex justify-center">
          <button type="button" className="h-11 rounded-full bg-ink px-4 text-sm text-white" onClick={() => void consensus()} disabled={pending || visible.every((column) => !column.text)}>Generate consensus</button>
        </div>
        {error ? <div className="mx-auto mt-4 max-w-xl"><SendFailureCard failure={error} onRetry={retryAction ? retryFailedAction : undefined} disabled={pending} /></div> : null}
      </div>
      <form className="mx-auto w-full max-w-3xl px-4 py-4" onSubmit={(event) => { event.preventDefault(); const value = text; setText(""); void submit(value); }}>
        {reply ? <ReplyChip prefix={reply.prefix} label={firstLine(reply.quote)} onCancel={() => setReply(null)} /> : null}
        <div className="flex items-center gap-2">
        <div className="flex -space-x-2" aria-hidden>
          {avatars.map((column) => <ProviderMark key={column.ref} provider={column.provider} size={28} />)}
        </div>
        <label className="sr-only" htmlFor="compare-prompt">Message models</label>
        <TextInput id="compare-prompt" value={text} onChange={(event) => setText(event.target.value)} placeholder={`Message ${Math.max(visible.length, selection.refs.length) || 1} models...`} className="h-12 flex-1 rounded-full" />
        <button type="button" className="h-9 rounded-full bg-sidebar px-3 text-sm" onClick={() => setOpen(true)}>Models</button>
        <button type="submit" className="inline-flex h-11 w-11 items-center justify-center rounded-full bg-emerald text-white" aria-label="Send" disabled={pending}><Send className="h-4 w-4" /></button>
        </div>
      </form>
      {selectionAsk ? <SelectionMenu x={selectionAsk.x} y={selectionAsk.y} onAsk={() => { setReply({ id: selectionAsk.id, quote: selectionAsk.text, prefix: "Asking about" }); setSelectionAsk(null); }} onReply={() => { setReply({ id: selectionAsk.id, quote: selectionAsk.text, prefix: "Replying to" }); setSelectionAsk(null); }} /> : null}
      <ModelPicker open={open} onOpenChange={setOpen} selection={selection} onApply={apply} />
    </div>
  );
}
