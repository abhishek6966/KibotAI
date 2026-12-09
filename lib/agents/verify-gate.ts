export type ToolLog = { tool: string; detail: string };

export type GateInput = {
  goal: string;
  text: string;
  tools: ToolLog[];
  fetchedUrls: string[];
  expect?: "markdown" | "json" | "plain";
};

export function verifyAgainstGoal(input: GateInput) {
  const issues: string[] = [];
  if (/\b(ran|executed|tested the code|I ran)\b/i.test(input.text) && !input.tools.some((tool) => tool.tool === "code")) {
    issues.push("The reply says code ran, but the code tool has no result.");
  }
  const cited = [...input.text.matchAll(/https?:\/\/[^\s)]+/g)].map((match) => match[0].replace(/[.,]$/, ""));
  for (const url of cited) {
    if (!input.fetchedUrls.includes(url)) issues.push(`Cited source was not fetched: ${url}`);
  }
  if (/\bincreased\b/i.test(input.text) && /\bdecreased\b/i.test(input.text)) {
    issues.push("The reply both increases and decreases the same claim.");
  }
  if (input.expect === "json") {
    try { JSON.parse(input.text); } catch { issues.push("Expected JSON and the reply is not JSON."); }
  }
  if (input.expect === "markdown" && !/^#{1,3}\s/m.test(input.text) && !input.text.includes("\n- ")) {
    issues.push("Expected markdown with a heading or a list.");
  }
  if (input.text.trim().length < 8) issues.push("The reply is too short to meet the goal.");
  const question = issues[0] ? `I cannot mark this done. ${issues[0]} What should I use instead?` : "";
  return { ok: issues.length === 0, issues, question };
}

export async function runVerificationGate(input: GateInput & {
  retries: number;
  revise: (critique: string) => Promise<string>;
}) {
  let text = input.text;
  const critiques: string[] = [];
  for (let attempt = 0; attempt <= input.retries; attempt += 1) {
    const check = verifyAgainstGoal({ ...input, text });
    if (check.ok) return { status: "done" as const, text, critiques };
    critiques.push(check.issues.join(" "));
    if (attempt === input.retries) return { status: "needs-input" as const, text, question: check.question, critiques };
    text = await input.revise(check.issues.join("\n"));
  }
  return { status: "needs-input" as const, text, question: "What is missing?", critiques };
}
