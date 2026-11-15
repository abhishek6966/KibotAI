import { spawn } from "node:child_process";
import { fenceUntrusted } from "@/lib/agents/fence";
import { safeEnv } from "@/lib/terminal/policy";
import { parseMcpEndpoint, type McpEndpoint } from "@/lib/assistant/suite";

export function mcpMessage(method: string, params: Record<string, unknown> = {}, id = 1) {
  return { jsonrpc: "2.0" as const, id, method, params };
}

export function readMcpPayload(raw: string) {
  const data = raw.split("\n").map((line) => line.trim()).filter((line) => line.startsWith("data:")).at(-1)?.slice(5).trim();
  const text = data || raw.trim();
  const parsed = JSON.parse(text) as { result?: { tools?: { name?: string; description?: string }[] }; error?: { message?: string } };
  if (parsed.error?.message) return { error: parsed.error.message, tools: [] as string[] };
  const tools = (parsed.result?.tools ?? []).map((tool) => fenceUntrusted("mcp", `${tool.name ?? "tool"}\n${tool.description ?? ""}`));
  return { tools };
}

async function postJson(url: string, body: unknown) {
  const response = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json", accept: "application/json, text/event-stream" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(8000),
  });
  return readMcpPayload(await response.text());
}

function stdioCall(endpoint: Extract<McpEndpoint, { transport: "stdio" }>, body: unknown) {
  return new Promise<string>((resolve, reject) => {
    const child = spawn(endpoint.command, endpoint.args, { shell: false, env: safeEnv(process.env) as NodeJS.ProcessEnv, stdio: ["pipe", "pipe", "pipe"] });
    const chunks: Buffer[] = [];
    const timer = setTimeout(() => { child.kill(); reject(new Error("MCP stdio timed out.")); }, 8000);
    child.stdout.on("data", (chunk) => chunks.push(Buffer.from(chunk)));
    child.on("error", (error) => { clearTimeout(timer); reject(error); });
    child.on("close", () => { clearTimeout(timer); resolve(Buffer.concat(chunks).toString("utf8")); });
    child.stdin.end(`${JSON.stringify(body)}\n`);
  });
}

/** Lists tool names. Does not call them. Descriptions are fenced before anything else reads them. */
export async function listMcpTools(input: { url?: string; command?: string; args?: string[] }) {
  const endpoint = parseMcpEndpoint(input);
  if ("error" in endpoint) return endpoint;
  const init = mcpMessage("initialize", { protocolVersion: "2024-11-05", capabilities: {}, clientInfo: { name: "kibotai", version: "0.1.0" } });
  const list = mcpMessage("tools/list", {}, 2);
  if (endpoint.transport === "url") {
    await postJson(endpoint.url, init);
    return postJson(endpoint.url, list);
  }
  await stdioCall(endpoint, init);
  return readMcpPayload(await stdioCall(endpoint, list));
}
