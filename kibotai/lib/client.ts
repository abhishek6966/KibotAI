export async function readEventStream(response: Response, onEvent: (event: Record<string, unknown>) => void) {
  if (!response.ok) {
    const body = (await response.json().catch(() => ({ error: "Request failed." }))) as { error?: string };
    throw new Error(body.error || "Request failed.");
  }
  if (!response.body) throw new Error("No stream.");
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const chunks = buffer.split("\n\n");
    buffer = chunks.pop() ?? "";
    for (const chunk of chunks) {
      const line = chunk.split("\n").find((item) => item.startsWith("data:"));
      if (!line) continue;
      onEvent(JSON.parse(line.slice(5).trim()) as Record<string, unknown>);
    }
  }
}

/** Same pair of signals Astryx uses: isComposing, plus keyCode 229 for IMEs that lag the flag. */
export function isImeKeyEvent(event: { isComposing?: boolean; keyCode?: number; nativeEvent?: { isComposing?: boolean; keyCode?: number } }) {
  const native = event.nativeEvent ?? event;
  return native.isComposing === true || native.keyCode === 229;
}

export function isComposingEnter(event: { key: string; nativeEvent: { isComposing?: boolean; keyCode?: number } }) {
  return event.key === "Enter" && isImeKeyEvent(event);
}
