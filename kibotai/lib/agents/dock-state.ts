import { toggleReaction } from "@/lib/chat/reply";

export type AgentRunTrace = {
  role: string;
  action: string;
  result: string;
  status: "done" | "error";
};

export type AgentTeamMessage = { from: string; to: string; kind: string; text: string };

export type DockTurn = {
  id: string;
  role: "user" | "assistant";
  content: string;
  quote?: string;
  replyToId?: string;
  reactions?: string[];
  failed?: boolean;
  errorTitle?: string;
  errorDetail?: string;
  errorSettings?: boolean;
  file?: { name: string; href: string; mime: string };
  trace?: AgentRunTrace[];
  verified?: boolean;
  teamMessages?: AgentTeamMessage[];
  approval?: { id: string; agentId: string; agentName: string; description: string; status: "pending" | "executing" | "approved" | "denied" | "error" | "expired" };
};

export type AgentStatus = "ready" | "working" | "waiting" | "done" | "error";

export type AgentThread = {
  conversationId: string | null;
  turns: DockTurn[];
  paused: boolean;
  draft: string;
  status: AgentStatus;
  activity?: string;
};

export type ThreadMap = Record<string, AgentThread>;

export function blankThread(): AgentThread {
  return { conversationId: null, turns: [], paused: false, draft: "", status: "ready" };
}

export function activityWord(activity?: string) {
  const text = activity?.toLowerCase() ?? "";
  if (/(approval|waiting)/.test(text)) return "Waiting";
  if (/(planner|planning|\bplan\b)/.test(text)) return "Planning";
  if (/(research|search|scout|evidence)/.test(text)) return "Researching";
  if (/(verif|critic|review|check)/.test(text)) return "Reviewing";
  if (/(synth|writ|draft|compos)/.test(text)) return "Writing";
  if (/(collaborat|hand.?off|delegat|shared work)/.test(text)) return "Collaborating";
  if (/(analyst|coder|working|assigned slice)/.test(text)) return "Working";
  return "Thinking";
}

export function restoreThread(cached: Partial<AgentThread>): AgentThread {
  const thread = { ...blankThread(), ...cached };
  const status: AgentStatus = thread.paused ? "waiting" : thread.turns.some((turn) => turn.failed) ? "error" : "ready";
  return { ...thread, status, activity: undefined };
}

export function mergeTurnsById(local: DockTurn[], remote: DockTurn[]): DockTurn[] {
  const localById = new Map(local.map((turn) => [turn.id, turn]));
  const remoteIds = new Set(remote.map((turn) => turn.id));
  const merged = remote.map((turn) => {
    const cached = localById.get(turn.id);
    return cached ? { ...cached, ...turn } : turn;
  });
  return [...merged, ...local.filter((turn) => !remoteIds.has(turn.id))];
}

export function threadFor(map: ThreadMap, agentId: string): AgentThread {
  return map[agentId] ?? blankThread();
}

export function withThread(map: ThreadMap, agentId: string, update: (thread: AgentThread) => AgentThread): ThreadMap {
  return { ...map, [agentId]: update(threadFor(map, agentId)) };
}

export function setPaused(map: ThreadMap, agentId: string, paused: boolean): ThreadMap {
  return withThread(map, agentId, (thread) => ({ ...thread, paused, status: paused ? "waiting" : thread.status === "waiting" ? "ready" : thread.status }));
}

export function reactInThread(map: ThreadMap, agentId: string, messageId: string, emoji: string): ThreadMap {
  return withThread(map, agentId, (thread) => ({
    ...thread,
    turns: thread.turns.map((turn) => (turn.id === messageId ? { ...turn, reactions: toggleReaction(turn.reactions ?? [], emoji) } : turn)),
  }));
}

export const AGENT_THREAD_CACHE_PREFIX = "kibotai-agent-thread:";
export const threadCacheKey = (agentId: string) => `${AGENT_THREAD_CACHE_PREFIX}${agentId}`;
