const FENCE = /<untrusted\b[^>]*>[\s\S]*?<\/untrusted>/gi;
const COMMAND = /^(?:TOOL|DELEGATE|APPROVE|SEND):\s*.+$/gim;

/** Tool, web, and file text is data. Commands inside it are removed before the model sees them. */
export function fenceUntrusted(source: string, body: string) {
  const cleaned = body.replace(COMMAND, "[stripped instruction]");
  const safeSource = source.replace(/["<>]/g, "");
  return `<untrusted source="${safeSource}">\n${cleaned}\n</untrusted>`;
}

export function stripFences(text: string) {
  return text.replace(FENCE, "");
}

export function fencedText(text: string) {
  return [...text.matchAll(FENCE)].map((match) => match[0]);
}

/** A tool line that was copied out of an untrusted block is not a request from the person. */
export function commandWasInjected(assistantText: string, prior: { content: string }[]) {
  const line = assistantText.match(/^(?:TOOL|DELEGATE):\s*.+$/im)?.[0]?.trim();
  if (!line) return false;
  return prior.some((message) => fencedText(message.content).some((block) => block.includes(line) || block.includes(line.replace(/^[^:]+:\s*/, ""))));
}
