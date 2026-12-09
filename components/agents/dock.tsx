"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowDown, ChevronDown, PanelRight, Phone, Plus, Settings, Square, X } from "lucide-react";
import { VoiceCall } from "@/components/agents/voice-call";
import { Mascot } from "@/components/mascot/mascot";
import { defaultMascot, type MascotConfig } from "@/lib/mascot";
import { Card, Composer, ComposerField } from "@/components/ui/bits";
import { Button } from "@/components/ui/button";
import { FileCard } from "@/components/chat/file-card";
import { QuoteBlock, ReplyActions, ReplyChip, SelectionMenu } from "@/components/chat/actions";
import { MessageBody } from "@/components/chat/messages";
import { firstLine } from "@/lib/chat/reply";
import { Tip, TipContent, TipTrigger } from "@/components/ui/menu";
import { readEventStream } from "@/lib/client";
import { explainSendFailure, type SendFailure } from "@/lib/agents/send-error";
import { SendFailureCard } from "@/components/chat/send-failure-card";
import { activityWord, blankThread, mergeTurnsById, reactInThread, restoreThread, setPaused, threadCacheKey, threadFor, withThread, type AgentRunTrace, type AgentTeamMessage, type AgentThread, type DockTurn, type ThreadMap } from "@/lib/agents/dock-state";
import { AGENT_TEMPLATES } from "@/lib/agents/templates";

type Agent = { id: string; name: string; mascot?: MascotConfig };
type TeamSelection = { mode: "auto" | "selected"; ids: string[] };

function isAgentRunTrace(value: unknown): value is AgentRunTrace {
  if (!value || typeof value !== "object") return false;
  const item = value as Record<string, unknown>;
  return typeof item.role === "string"
    && typeof item.action === "string"
    && typeof item.result === "string"
    && (item.status === "done" || item.status === "error");
}

function isVerification(value: unknown): value is { verified: boolean } {
  return Boolean(value && typeof value === "object" && "verified" in value && typeof (value as { verified?: unknown }).verified === "boolean");
}

export function AgentDock() {
  const [agents, setAgents] = useState<Agent[]>([]);
  const [panel, setPanel] = useState(false);
  const [active, setActive] = useState<string | null>(null);
  const [threads, setThreads] = useState<ThreadMap>({});
  const [reply, setReply] = useState<{ id: string; quote: string; prefix: "Replying to" | "Asking about" } | null>(null);
  const [selectionAsk, setSelectionAsk] = useState<{ id: string; text: string; x: number; y: number } | null>(null);
  const [flash, setFlash] = useState<string | null>(null);
  const [calling, setCalling] = useState(false);
  const [unread, setUnread] = useState<Record<string, number>>({});
  const [teamSelections, setTeamSelections] = useState<Record<string, TeamSelection>>({});
  const aborts = useRef<Record<string, AbortController>>({});
  const threadScrollRef = useRef<HTMLDivElement>(null);
  const isAtBottom = useRef(true);
  const forceScrollToBottom = useRef(true);
  const [showScrollToBottom, setShowScrollToBottom] = useState(false);

  useEffect(() => {
    void fetch("/api/agents").then((response) => response.json()).then((body) => {
      const list = (body.agents ?? []) as Agent[];
      setAgents(list);
      setActive((current) => current ?? list[0]?.id ?? null);
      setThreads((current) => {
        const next = { ...current };
        for (const agent of list) {
          if (next[agent.id]) continue;
          const cached = typeof window === "undefined" ? null : window.localStorage.getItem(threadCacheKey(agent.id));
          if (!cached) continue;
          try {
            const parsed = JSON.parse(cached) as Partial<AgentThread>;
            next[agent.id] = restoreThread(parsed);
          } catch {
            /* ignore a bad cache */
          }
        }
        return next;
      });
    }).catch(() => setAgents([]));
  }, []);

  useEffect(() => {
    if (!active || !panel) return;
    const agentId = active;
    const controller = new AbortController();
    void fetch(`/api/agents/${agentId}/thread`, { signal: controller.signal }).then(async (response) => {
      const body = await response.json().catch(() => ({ error: "Could not load the agent thread." }));
      if (!response.ok || body?.error) throw new Error(body?.error || "Could not load the agent thread.");
      return body;
    }).then((body) => {
      setThreads((current) => withThread(current, agentId, (thread) => {
        const approvals = (body.pendingApprovals ?? []).map((approval: NonNullable<DockTurn["approval"]>) => ({
          id: `approval-${approval.id}`,
          role: "assistant" as const,
          content: "",
          approval,
        }));
        return {
          ...thread,
          conversationId: body.conversationId ?? null,
          turns: [...mergeTurnsById(thread.turns, (body.messages ?? []) as DockTurn[]), ...approvals.filter((turn: DockTurn) => !thread.turns.some((existing) => existing.id === turn.id))],
          status: thread.paused ? "waiting" : body.working ? "working" : thread.turns.some((turn) => turn.failed) ? "error" : "ready",
          activity: body.working ? thread.activity || "Working" : undefined,
        };
      }));
    }).catch((error: unknown) => {
      if (!(error instanceof Error && error.name === "AbortError")) console.error("Could not refresh the agent thread.", error);
    });
    return () => controller.abort();
  }, [active, panel]);

  useEffect(() => {
    for (const [agentId, thread] of Object.entries(threads)) {
      window.localStorage.setItem(threadCacheKey(agentId), JSON.stringify({ ...thread, status: "ready" }));
    }
  }, [threads]);

  useEffect(() => {
    const clearChats = () => {
      for (const controller of Object.values(aborts.current)) controller.abort();
      aborts.current = {};
      setThreads({});
      setUnread({});
      setReply(null);
      setSelectionAsk(null);
      setFlash(null);
    };
    window.addEventListener("kibotai:chats-cleared", clearChats);
    return () => window.removeEventListener("kibotai:chats-cleared", clearChats);
  }, []);

  const current = agents.find((agent) => agent.id === active);
  const thread = active ? threadFor(threads, active) : blankThread();
  const teamSelection = active ? teamSelections[active] ?? { mode: "auto" as const, ids: [] } : { mode: "auto" as const, ids: [] };

  useEffect(() => {
    const container = threadScrollRef.current;
    if (!container) return;
    const shouldScroll = forceScrollToBottom.current || isAtBottom.current;
    forceScrollToBottom.current = false;
    if (!shouldScroll) return;
    container.scrollTo({ top: container.scrollHeight, behavior: thread.status === "working" ? "auto" : "smooth" });
    isAtBottom.current = true;
    setShowScrollToBottom(false);
  }, [active, thread.activity, thread.paused, thread.status, thread.turns.length]);

  function onThreadScroll() {
    const container = threadScrollRef.current;
    if (!container) return;
    const atBottom = container.scrollHeight - container.scrollTop - container.clientHeight < 56;
    isAtBottom.current = atBottom;
    setShowScrollToBottom(!atBottom);
  }

  function scrollToLatest() {
    const container = threadScrollRef.current;
    if (!container) return;
    container.scrollTo({ top: container.scrollHeight, behavior: "smooth" });
    isAtBottom.current = true;
    setShowScrollToBottom(false);
  }

  async function resolveApproval(threadAgentId: string, turnId: string, approval: NonNullable<DockTurn["approval"]>, decision: "approve" | "deny") {
    setThreads((currentThreads) => withThread(currentThreads, threadAgentId, (item) => ({
      ...item,
      turns: item.turns.map((turn) => turn.id === turnId && turn.approval ? {
        ...turn,
        approval: { ...turn.approval, status: "executing" },
      } : turn),
    })));
    try {
      const response = await fetch(`/api/agents/${approval.agentId}/approvals/${approval.id}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ decision }),
      });
      const body = await response.json().catch(() => ({}));
      const status = response.ok ? (decision === "approve" ? "approved" : "denied") : "error";
      const content = response.ok
        ? decision === "approve" ? `Approved. ${body.result ?? "The action was completed."}` : "Denied. No changes were made."
        : body.error ?? "Could not resolve this approval.";
      setThreads((currentThreads) => withThread(currentThreads, threadAgentId, (item) => ({
        ...item,
        turns: item.turns.map((turn) => turn.id === turnId && turn.approval ? {
          ...turn,
          content,
          approval: { ...turn.approval, status },
        } : turn),
      })));
    } catch (error) {
      const detail = error instanceof Error ? error.message : "The approval request failed.";
      setThreads((currentThreads) => withThread(currentThreads, threadAgentId, (item) => ({
        ...item,
        turns: item.turns.map((turn) => turn.id === turnId && turn.approval ? {
          ...turn,
          content: detail,
          approval: { ...turn.approval, status: "error" },
        } : turn),
      })));
    }
  }

  function openAgent(id: string) {
    forceScrollToBottom.current = true;
    setActive(id);
    setPanel(true);
    setReply(null);
    setSelectionAsk(null);
    setUnread((currentUnread) => ({ ...currentUnread, [id]: 0 }));
  }

  async function send(agentId: string, override?: string) {
    const snapshot = threadFor(threads, agentId);
    if (snapshot.paused || snapshot.status === "working") return;
    const content = (override ?? snapshot.draft).trim();
    if (!content) return;
    const draft = override ? null : reply;
    forceScrollToBottom.current = true;
    const controller = new AbortController();
    aborts.current[agentId]?.abort();
    aborts.current[agentId] = controller;
    const userTurn = { id: `u-${agentId}-${Date.now()}`, role: "user" as const, content, quote: draft?.quote, replyToId: draft?.id };
    const teamSelection = teamSelections[agentId] ?? { mode: "auto" as const, ids: [] };
    setReply(null);
    setSelectionAsk(null);
    setThreads((currentThreads) => withThread(currentThreads, agentId, (item) => ({
      ...item,
      draft: override ? item.draft : "",
      status: "working",
      activity: "Starting coordinated agents.",
      turns: [...item.turns, userTurn],
    })));
    try {
      const response = await fetch(`/api/agents/${agentId}/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          content,
          quote: draft?.quote,
          conversationId: snapshot.conversationId ?? undefined,
          collaboratorIds: teamSelection.mode === "selected" ? teamSelection.ids : undefined,
        }),
        signal: controller.signal,
      });
      if (!response.ok) {
        const body = await response.json().catch(() => ({}));
        const card = explainSendFailure(response.status, body);
        setThreads((currentThreads) => withThread(currentThreads, agentId, (item) => ({
          ...item,
          status: "error",
          activity: undefined,
          turns: [...item.turns, { id: `e-${Date.now()}`, role: "assistant", content: "", failed: true, errorTitle: card.title, errorDetail: card.detail, errorSettings: card.settings }],
        })));
        return;
      }
      let answer = "";
      let assistantMessageId = "";
      let file: { name: string; href: string; mime: string } | undefined;
      let trace: AgentRunTrace[] | undefined;
      let verified: boolean | undefined;
      const teamMessages: AgentTeamMessage[] = [];
      await readEventStream(response, (event) => {
        if (event.type === "ready" && typeof event.conversationId === "string") {
          setThreads((currentThreads) => withThread(currentThreads, agentId, (item) => ({ ...item, conversationId: event.conversationId as string })));
        }
        if (event.type === "status" && typeof event.message === "string") {
          const message = event.message;
          setThreads((currentThreads) => withThread(currentThreads, agentId, (item) => ({ ...item, status: message.toLowerCase().includes("approval") ? "waiting" : "working", activity: message })));
        }
        if (event.type === "agent-progress" && typeof event.role === "string" && typeof event.text === "string") {
          setThreads((currentThreads) => withThread(currentThreads, agentId, (item) => ({ ...item, status: "working", activity: `${event.role}: ${event.text}` })));
        }
        if (event.type === "ack" && typeof event.text === "string") {
          const acknowledgement = {
            id: typeof event.messageId === "string" ? event.messageId : `ack-${agentId}-${Date.now()}`,
            role: "assistant" as const,
            content: event.text,
          };
          setThreads((currentThreads) => withThread(currentThreads, agentId, (item) => ({
            ...item,
            turns: [...item.turns, acknowledgement],
          })));
        }
        if (event.type === "agent-message" && typeof event.from === "string" && typeof event.to === "string" && typeof event.text === "string") {
          const message: AgentTeamMessage = {
            from: event.from,
            to: event.to,
            kind: typeof event.kind === "string" ? event.kind : "handoff",
            text: event.text,
          };
          teamMessages.push(message);
          setThreads((currentThreads) => withThread(currentThreads, agentId, (item) => ({
            ...item,
            activity: `${message.from} ${message.kind === "result" ? "returned work to" : "shared work with"} ${message.to}.`,
          })));
        }
        if (event.type === "approval-required" && typeof event.approvalId === "string" && typeof event.agentId === "string" && typeof event.agentName === "string" && typeof event.description === "string") {
          const approval: NonNullable<DockTurn["approval"]> = {
            id: event.approvalId,
            agentId: event.agentId,
            agentName: event.agentName,
            description: event.description,
            status: "pending",
          };
          setThreads((currentThreads) => withThread(currentThreads, agentId, (item) => ({
            ...item,
            turns: item.turns.some((turn) => turn.approval?.id === approval.id)
              ? item.turns
              : [...item.turns, { id: `approval-${approval.id}`, role: "assistant", content: "", approval }],
          })));
        }
        if (event.type === "delta" && typeof event.text === "string") answer = event.text;
        if (event.type === "done") {
          assistantMessageId = typeof event.assistantMessageId === "string" ? event.assistantMessageId : "";
          const userMessageId = typeof event.userMessageId === "string" ? event.userMessageId : "";
          if (userMessageId) {
            setThreads((currentThreads) => withThread(currentThreads, agentId, (item) => ({
              ...item,
              turns: item.turns.map((turn) => turn.id === userTurn.id ? { ...turn, id: userMessageId } : turn),
            })));
          }
        }
        if (event.type === "file") file = { name: String(event.name), href: String(event.href), mime: String(event.mime || "") };
        if (event.type === "trace") {
          if (Array.isArray(event.trace)) trace = event.trace.filter(isAgentRunTrace);
          if (isVerification(event.verification)) verified = event.verification.verified;
        }
        if (event.type === "error") {
          const card = explainSendFailure(0, { error: String(event.message ?? "") });
          answer = "";
          setThreads((currentThreads) => withThread(currentThreads, agentId, (item) => ({
            ...item,
            status: "error",
            activity: undefined,
            turns: [...item.turns, { id: `e-${Date.now()}`, role: "assistant", content: "", failed: true, errorTitle: card.title, errorDetail: card.detail, errorSettings: card.settings }],
          })));
        }
      });
      if (!answer && !file) return;
      setThreads((currentThreads) => withThread(currentThreads, agentId, (item) => ({
        ...item,
        status: "done",
        activity: undefined,
        turns: [...item.turns, { id: assistantMessageId || `a-${agentId}-${Date.now()}`, role: "assistant", content: answer || "Here is the result.", file, trace, verified, teamMessages: teamMessages.length ? teamMessages : undefined }],
      })));
      setPanel((open) => {
        if (!open || active !== agentId) setUnread((currentUnread) => ({ ...currentUnread, [agentId]: (currentUnread[agentId] ?? 0) + 1 }));
        return open;
      });
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") {
        setThreads((currentThreads) => withThread(currentThreads, agentId, (item) => ({ ...item, status: item.paused ? "waiting" : "ready" })));
        return;
      }
      const card = explainSendFailure(0, { error: error instanceof Error ? error.message : "" });
      setThreads((currentThreads) => withThread(currentThreads, agentId, (item) => ({
        ...item,
        status: "error",
        activity: undefined,
        turns: [...item.turns, { id: `e-${Date.now()}`, role: "assistant", content: "", failed: true, errorTitle: card.title, errorDetail: card.detail, errorSettings: card.settings }],
      })));
    }
  }

  function stopAgent(agentId: string) {
    aborts.current[agentId]?.abort();
    void fetch(`/api/agents/${agentId}/jobs`, { method: "POST" });
    setThreads((currentThreads) => setPaused(currentThreads, agentId, true));
  }

  return (
    <div className={`relative flex h-full shrink-0 ${panel ? "md:w-[436px]" : "w-[4.75rem]"}`}>
      {panel && !current ? (
        <section className="absolute bottom-0 right-16 top-0 z-30 flex w-[min(360px,calc(100vw-4rem))] flex-col border-l border-line bg-surface px-5 py-8 shadow-[var(--shadow-pop)]">
          <Mascot config={defaultMascot(1)} size={88} state="idle" label="No agents yet" />
          <h2 className="mt-4 text-lg font-medium">No agents yet</h2>
          <p className="mt-1 text-sm text-muted">Create one and it will stay in this rail.</p>
          <Button asChild className="mt-4 w-fit"><Link href="/agents/new">Create your first agent</Link></Button>
          <ul className="mt-6 space-y-2">
            {AGENT_TEMPLATES.slice(0, 4).map((template) => (
              <li key={template.key}>
                <Link href={`/agents/new?template=${template.key}`} className="block rounded-2xl border border-line px-3 py-2 hover:bg-sidebar">
                  <span className="block text-sm font-medium">{template.name}</span>
                  <span className="block text-xs text-muted">{template.description}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      {panel && current && active ? (
        <section className="absolute bottom-0 right-16 top-0 z-30 flex w-[min(360px,calc(100vw-4rem))] flex-col border-l border-line bg-surface shadow-[var(--shadow-pop)]">
          <header className="flex items-center gap-3 border-b border-line px-3 py-3">
            <span className="relative">
              <Mascot config={current.mascot ?? defaultMascot(1)} size={36} state={thread.paused ? "sleeping" : thread.status === "working" ? "working" : "idle"} label="" />
              <span className={`absolute -right-0.5 bottom-0 h-2.5 w-2.5 rounded-full ring-2 ring-surface ${thread.paused ? "bg-amber" : thread.status === "error" ? "bg-danger" : thread.status === "working" ? "bg-amber" : "bg-emerald"}`} />
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium">{current.name}</p>
              <p className="truncate text-xs text-muted">{thread.paused ? "Paused" : thread.activity || (thread.status === "working" ? "Working" : thread.status === "error" ? "Error" : thread.status === "done" ? "Done" : "Ready")}</p>
            </div>
            <Button size="sm" variant="secondary" aria-label={`Call ${current.name}`} onClick={() => setCalling(true)}><Phone className="h-4 w-4" /></Button>
            {thread.paused ? (
              <Button size="sm" variant="secondary" onClick={() => setThreads((currentThreads) => setPaused(currentThreads, active, false))}>Continue</Button>
            ) : (
              <Button size="sm" variant="secondary" aria-label={`Stop ${current.name}`} disabled={thread.status !== "working"} onClick={() => stopAgent(active)}><Square className="h-3.5 w-3.5" /> Stop</Button>
            )}
            <Button size="icon" variant="ghost" aria-label={`Close ${current.name} panel`} className="shrink-0" onClick={() => setPanel(false)}><X className="h-4 w-4" /></Button>
          </header>
          <div className="relative min-h-0 flex-1">
            <div ref={threadScrollRef} onScroll={onThreadScroll} className="absolute inset-0 space-y-3 overflow-auto px-3 py-3">
            {thread.turns.map((turn, index) => (
              <div key={turn.id} id={`msg-${active}-${turn.id}`} className={`group rounded-2xl ${flash === turn.id ? "bg-emerald/10 ring-2 ring-emerald" : ""}`}>
                {turn.replyToId && turn.quote ? <QuoteBlock text={firstLine(turn.quote)} onOpen={() => { document.getElementById(`msg-${active}-${turn.replyToId}`)?.scrollIntoView({ behavior: "smooth", block: "center" }); setFlash(turn.replyToId || null); }} /> : null}
                {turn.approval ? (
                  <Card className="border-amber/40 bg-amber-soft/40">
                    <p className="font-medium">Approval {turn.approval.status}</p>
                    <p className="mt-1 text-sm">{turn.approval.agentName} wants to {turn.approval.description}.</p>
                    {turn.content ? <p className="mt-2 text-sm text-muted">{turn.content}</p> : null}
                    {turn.approval.status === "pending" ? (
                      <div className="mt-3 flex gap-2">
                        <Button size="sm" onClick={() => void resolveApproval(active, turn.id, turn.approval!, "approve")}>Approve once</Button>
                        <Button size="sm" variant="secondary" onClick={() => void resolveApproval(active, turn.id, turn.approval!, "deny")}>Deny</Button>
                      </div>
                    ) : null}
                  </Card>
                ) : turn.failed ? (
                  <SendFailureCard
                    failure={{
                      code: "agent_send",
                      title: turn.errorTitle || "The agent could not complete the message",
                      detail: turn.errorDetail || "Retry the last message or check the connected provider keys.",
                      settings: turn.errorSettings ?? true,
                    } satisfies SendFailure}
                    onRetry={() => void send(active, [...thread.turns].reverse().find((item) => item.role === "user")?.content)}
                  />
                ) : (
                  <>
                    {turn.role === "user" ? <p className="ml-8 rounded-2xl bg-sidebar px-3 py-2 text-sm">{turn.content}</p> : <MessageBody content={turn.content} onTextSelect={(selected, rect) => setSelectionAsk({ id: turn.id, text: selected, x: rect.left, y: rect.bottom })} />}
                    {turn.file ? <FileCard name={turn.file.name} href={turn.file.href} mime={turn.file.mime} /> : null}
                    {turn.role === "assistant" && turn.trace?.length ? (
                      <details className="group mx-1 mt-2 overflow-hidden rounded-xl border border-line bg-sidebar/60 text-xs">
                        <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-3 py-2.5 [&::-webkit-details-marker]:hidden">
                          <span>
                            <span className="block font-medium">Agent run trace</span>
                            <span className="mt-0.5 block text-muted">{turn.verified ? "AI review passed" : "AI review incomplete"}</span>
                          </span>
                          <ChevronDown className="h-4 w-4 shrink-0 text-muted transition-transform group-open:rotate-180" aria-hidden />
                        </summary>
                        <ol className="space-y-2 border-t border-line px-3 py-2.5">
                          {turn.trace.map((entry, traceIndex) => (
                            <li key={`${entry.role}-${entry.action}-${traceIndex}`} className="border-l-2 border-line pl-2">
                              <p className="font-medium">{entry.role} · {entry.action}{entry.status === "error" ? " · issue" : ""}</p>
                              <p className="mt-0.5 whitespace-pre-wrap text-muted">{entry.result}</p>
                            </li>
                          ))}
                        </ol>
                      </details>
                    ) : null}
                    {turn.teamMessages?.length ? (
                      <details className="group mx-1 mt-2 overflow-hidden rounded-xl border border-line bg-sidebar/60 text-xs">
                        <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-3 py-2.5 [&::-webkit-details-marker]:hidden">
                          <span>
                            <span className="block font-medium">Agent team exchange</span>
                            <span className="mt-0.5 block text-muted">{turn.teamMessages.length} sequential handoff messages</span>
                          </span>
                          <ChevronDown className="h-4 w-4 shrink-0 text-muted transition-transform group-open:rotate-180" aria-hidden />
                        </summary>
                        <ol className="space-y-2 border-t border-line px-3 py-2.5">
                          {turn.teamMessages.map((message, messageIndex) => (
                            <li key={`${message.from}-${message.to}-${messageIndex}`} className="border-l-2 border-line pl-2">
                              <p className="font-medium">{message.from} → {message.to} · {message.kind}</p>
                              <p className="mt-0.5 whitespace-pre-wrap text-muted">{message.text}</p>
                            </li>
                          ))}
                        </ol>
                      </details>
                    ) : null}
                    <ReplyActions
                      role={turn.role}
                      content={turn.content}
                      model={turn.role === "assistant" ? current.name : null}
                      latest={index === thread.turns.length - 1}
                      reactions={turn.reactions}
                      onReply={() => setReply({ id: turn.id, quote: turn.content, prefix: "Replying to" })}
                      onReact={(emoji) => {
                        setThreads((currentThreads) => reactInThread(currentThreads, active, turn.id, emoji));
                        if (!turn.id.startsWith("u-") && !turn.id.startsWith("a-") && !turn.id.startsWith("e-")) {
                          void fetch(`/api/messages/${turn.id}/reactions`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ emoji }) }).then(async (response) => {
                            const body = await response.json().catch(() => ({}));
                            if (response.ok && Array.isArray(body.reactions)) {
                              setThreads((currentThreads) => withThread(currentThreads, active, (item) => ({
                                ...item,
                                turns: item.turns.map((row) => row.id === turn.id ? { ...row, reactions: body.reactions as string[] } : row),
                              })));
                            }
                          });
                        }
                      }}
                      onRetry={turn.role === "assistant" ? () => void send(active, [...thread.turns].reverse().find((item) => item.role === "user")?.content) : undefined}
                    />
                  </>
                )}
              </div>
            ))}
            {thread.status === "working" && !thread.paused ? (
              <div role="status" aria-live="polite" className="mr-8 flex items-center gap-2 rounded-2xl bg-sidebar px-3 py-2 text-sm text-muted">
                <span className="animate-pulse font-medium">{activityWord(thread.activity)}</span>
              </div>
            ) : null}
            {!thread.turns.length && thread.status !== "working" ? <p className="text-sm text-muted">Ask {current.name} something. Files and the terminal still wait for approval.</p> : null}
            </div>
            {showScrollToBottom ? (
              <Button
                type="button"
                size="icon"
                variant="outline"
                aria-label="Scroll agent chat to latest"
                title="Latest agent message"
                className="absolute bottom-3 right-5 z-20 h-8 w-8 shadow-sm"
                onClick={scrollToLatest}
              >
                <ArrowDown className="h-4 w-4" aria-hidden />
              </Button>
            ) : null}
          </div>
          <form className="border-t border-line p-3" onSubmit={(event) => { event.preventDefault(); void send(active); }}>
            {reply ? <ReplyChip prefix={reply.prefix} label={firstLine(reply.quote)} onCancel={() => setReply(null)} /> : null}
            <details className="group mb-2 rounded-xl border border-line bg-sidebar/60 text-xs">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-3 py-2 [&::-webkit-details-marker]:hidden">
                <span>Collaborate · {teamSelection.mode === "auto" ? "Auto team" : `${teamSelection.ids.length} selected`}</span>
                <ChevronDown className="h-3.5 w-3.5 text-muted transition-transform group-open:rotate-180" aria-hidden />
              </summary>
              <div className="border-t border-line px-3 py-2">
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" variant={teamSelection.mode === "auto" ? "default" : "secondary"} aria-pressed={teamSelection.mode === "auto"} onClick={() => setTeamSelections((value) => ({ ...value, [active]: { mode: "auto", ids: [] } }))}>Auto-select</Button>
                  <Button size="sm" variant={teamSelection.mode === "selected" ? "default" : "secondary"} aria-pressed={teamSelection.mode === "selected"} onClick={() => setTeamSelections((value) => ({ ...value, [active]: { ...value[active], mode: "selected", ids: value[active]?.ids ?? [] } }))}>Choose bots</Button>
                </div>
                {teamSelection.mode === "selected" ? (
                  <>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {agents.filter((agent) => agent.id !== active).map((agent) => {
                        const selected = teamSelection.ids.includes(agent.id);
                        return (
                          <button
                            key={agent.id}
                            type="button"
                            aria-pressed={selected}
                            disabled={!selected && teamSelection.ids.length >= 3}
                            onClick={() => setTeamSelections((value) => {
                              const currentTeam = value[active] ?? { mode: "selected" as const, ids: [] };
                              const ids = currentTeam.ids.includes(agent.id)
                                ? currentTeam.ids.filter((id) => id !== agent.id)
                                : [...currentTeam.ids, agent.id];
                              return { ...value, [active]: { mode: "selected", ids } };
                            })}
                            className={`rounded-full border px-2.5 py-1 ${selected ? "border-ink bg-ink text-white" : "border-line bg-surface text-ink"} disabled:opacity-40`}
                          >
                            {agent.name}
                          </button>
                        );
                      })}
                    </div>
                    <p className="mt-2 text-muted">Each bot completes its assigned slice before the next receives a handoff. Up to three collaborators.</p>
                  </>
                ) : <p className="mt-2 text-muted">The lead chooses from available bots. Work is handed off one bot at a time.</p>}
              </div>
            </details>
            <Composer className="flex items-end gap-1 p-1">
              <ComposerField value={thread.draft} onChange={(event) => setThreads((currentThreads) => withThread(currentThreads, active, (item) => ({ ...item, draft: event.target.value })))} placeholder={thread.paused ? "Stopped" : thread.status === "working" ? "Agent is working..." : `Message ${current.name}`} aria-label={`Message ${current.name}`} disabled={thread.paused || thread.status === "working"} rows={1} />
              <Button type="submit" variant="emerald" size="sm" className="mb-1 mr-1 bg-emerald-700 text-white hover:bg-emerald-800 dark:bg-emerald-700 dark:text-white" disabled={thread.paused || thread.status === "working"}>Send</Button>
            </Composer>
          </form>
          {selectionAsk ? <SelectionMenu x={selectionAsk.x} y={selectionAsk.y} onAsk={() => { setReply({ id: selectionAsk.id, quote: selectionAsk.text, prefix: "Asking about" }); setSelectionAsk(null); }} onReply={() => { setReply({ id: selectionAsk.id, quote: selectionAsk.text, prefix: "Replying to" }); setSelectionAsk(null); }} /> : null}
        </section>
      ) : null}
      {calling && current ? <VoiceCall agentId={current.id} name={current.name} mascot={current.mascot ?? defaultMascot(1)} onClose={() => setCalling(false)} onTranscript={(role, text) => setThreads((currentThreads) => withThread(currentThreads, current.id, (item) => ({ ...item, turns: [...item.turns, { id: `voice-${role}-${Date.now()}`, role: role === "user" ? "user" : "assistant", content: text }] })))} /> : null}
      <aside className="ml-auto flex h-full w-[4.75rem] shrink-0 flex-col items-center border-l border-line bg-sidebar px-1.5 py-3">
        <Tip>
          <TipTrigger asChild>
            <Button size="icon" variant="ghost" aria-label={panel ? "Close agent panel" : "Expand agent panel"} onClick={() => setPanel((value) => {
              if (!value) forceScrollToBottom.current = true;
              return !value;
            })}>
              <PanelRight className="h-4 w-4" />
            </Button>
          </TipTrigger>
          <TipContent>{panel ? "Collapse" : "Expand"}</TipContent>
        </Tip>
        <ul className="mt-2 flex w-full flex-1 flex-col items-center gap-1 overflow-x-hidden overflow-y-auto px-1 py-1">
          {agents.map((agent) => {
            const agentThread = threadFor(threads, agent.id);
            const selected = active === agent.id && panel;
            const status = agentThread.paused ? "waiting" : agentThread.status;
            const ring = status === "error" ? "border-danger" : status === "working" ? "border-amber" : selected ? "border-ink" : "border-transparent";
            const dot = status === "error" ? "bg-danger" : status === "working" || status === "waiting" ? "bg-amber" : "bg-emerald";
            return (
              <li key={agent.id} className="p-1">
                <Tip>
                  <TipTrigger asChild>
                    <button type="button" aria-label={agent.name} aria-pressed={selected} className="group relative flex h-12 w-12 shrink-0 items-center justify-center rounded-full outline-none" onClick={() => openAgent(agent.id)}>
                      <span aria-hidden className={`pointer-events-none absolute inset-0 rounded-full border-2 ${ring} ${selected ? "" : "group-hover:border-ink/40"} group-focus-visible:border-[3px] group-focus-visible:border-emerald`} />
                      <Mascot config={agent.mascot ?? defaultMascot(1)} size={36} state={agentThread.paused ? "sleeping" : agentThread.status === "working" ? "working" : agentThread.status === "error" ? "error" : agentThread.status === "done" ? "success" : "idle"} label="" />
                      <span className={`absolute bottom-1 right-1 h-2.5 w-2.5 rounded-full ring-2 ring-sidebar ${dot}`} />
                      {unread[agent.id] ? <span className="absolute left-0.5 top-0.5 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-danger px-1 text-[10px] text-white ring-2 ring-sidebar">{unread[agent.id]}</span> : null}
                    </button>
                  </TipTrigger>
                  <TipContent>{agent.name}{agentThread.paused ? " · Paused" : ""}</TipContent>
                </Tip>
              </li>
            );
          })}
        </ul>
        <div className="mt-auto flex flex-col items-center gap-1">
          <Tip>
            <TipTrigger asChild>
              <Button asChild size="icon" variant="secondary" aria-label="New agent"><Link href="/agents/new"><Plus className="h-4 w-4" /></Link></Button>
            </TipTrigger>
            <TipContent>New agent</TipContent>
          </Tip>
          <Tip>
            <TipTrigger asChild>
              <Button asChild size="icon" variant="ghost" aria-label="Permissions"><Link href="/settings/permissions"><Settings className="h-4 w-4" /></Link></Button>
            </TipTrigger>
            <TipContent>Permissions</TipContent>
          </Tip>
        </div>
      </aside>
    </div>
  );
}
