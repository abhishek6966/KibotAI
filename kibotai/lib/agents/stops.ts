const stops = new Set<string>();

export function stopAgent(id: string) {
  stops.add(id);
}

export function agentStopped(id: string) {
  return stops.has(id);
}

export function clearStop(id: string) {
  stops.delete(id);
}
