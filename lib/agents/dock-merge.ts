import type { DockTurn } from "@/lib/agents/dock-state";

/** Merge a server thread into the local one for the same agent. A different agent id is ignored. */
export function mergeTurns(agentId: string, local: DockTurn[], remote: DockTurn[], remoteAgentId: string): DockTurn[] {
  if (agentId !== remoteAgentId) return local;
  const map = new Map<string, DockTurn>();
  const order: string[] = [];
  for (const turn of remote) {
    map.set(turn.id, { ...turn });
    order.push(turn.id);
  }
  for (const turn of local) {
    const prev = map.get(turn.id);
    if (!prev) {
      map.set(turn.id, turn);
      order.push(turn.id);
      continue;
    }
    map.set(turn.id, {
      ...prev,
      ...turn,
      content: turn.content || prev.content,
      reactions: turn.reactions ?? prev.reactions,
      file: turn.file ?? prev.file,
      failed: turn.failed || prev.failed,
      errorTitle: turn.errorTitle ?? prev.errorTitle,
      errorDetail: turn.errorDetail ?? prev.errorDetail,
    });
  }
  return order.map((id) => map.get(id)!);
}

export function replaceOptimisticIds(turns: DockTurn[], ids: { userMessageId?: string; assistantMessageId?: string }): DockTurn[] {
  let userReplaced = false;
  let assistantReplaced = false;
  return turns.map((turn) => {
    if (!userReplaced && ids.userMessageId && turn.role === "user" && turn.id.startsWith("u-")) {
      userReplaced = true;
      return { ...turn, id: ids.userMessageId };
    }
    if (!assistantReplaced && ids.assistantMessageId && turn.role === "assistant" && turn.id.startsWith("a-")) {
      assistantReplaced = true;
      return { ...turn, id: ids.assistantMessageId };
    }
    return turn;
  });
}
