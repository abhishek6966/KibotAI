import { classifyCommand } from "@/lib/terminal/policy";
import { shouldStayQuiet, triggerMatches, type RoutineTrigger, type TriggerEvent } from "@/lib/agents/triggers";
import { promptLeaksSecret } from "@/lib/agents/vault";

export type ConnectorAuth = "oauth" | "token" | "mcp";

export type ConnectorDef = {
  id: string;
  name: string;
  auth: ConnectorAuth;
  /** Server env that must be set before this connector can be used. MCP servers use the URL or command instead. */
  env?: string;
  flagged: boolean;
};

export const CONNECTORS: ConnectorDef[] = [
  { id: "gmail", name: "Gmail", auth: "oauth", env: "GOOGLE_CLIENT_ID", flagged: true },
  { id: "gcal", name: "Google Calendar", auth: "oauth", env: "GOOGLE_CLIENT_ID", flagged: true },
  { id: "drive", name: "Google Drive", auth: "oauth", env: "GOOGLE_CLIENT_ID", flagged: true },
  { id: "gsheets", name: "Google Sheets", auth: "oauth", env: "GOOGLE_CLIENT_ID", flagged: true },
  { id: "notion", name: "Notion", auth: "oauth", env: "NOTION_CLIENT_ID", flagged: true },
  { id: "slack", name: "Slack", auth: "oauth", env: "SLACK_CLIENT_ID", flagged: true },
  { id: "github", name: "GitHub", auth: "oauth", env: "GITHUB_CLIENT_ID", flagged: true },
  { id: "figma", name: "Figma", auth: "oauth", env: "FIGMA_CLIENT_ID", flagged: true },
  { id: "canva", name: "Canva", auth: "oauth", env: "CANVA_CLIENT_ID", flagged: true },
  { id: "outlook", name: "Outlook", auth: "oauth", env: "MICROSOFT_CLIENT_ID", flagged: true },
  { id: "twilio", name: "Phone calls", auth: "token", env: "TWILIO_AUTH_TOKEN", flagged: true },
  { id: "meetings", name: "Meeting bot", auth: "token", env: "MEETING_BOT_KEY", flagged: true },
  { id: "mcp", name: "MCP server", auth: "mcp", flagged: false },
];

export type McpEndpoint = { transport: "url"; url: string } | { transport: "stdio"; command: string; args: string[] };

export function parseMcpEndpoint(input: { url?: string; command?: string; args?: string[] }): McpEndpoint | { error: string } {
  if (input.url) {
    try {
      const url = new URL(input.url);
      if (url.protocol !== "https:" && url.protocol !== "http:") return { error: "MCP URLs must be http or https." };
      return { transport: "url", url: url.toString() };
    } catch {
      return { error: "That MCP URL is not valid." };
    }
  }
  const command = input.command?.trim() ?? "";
  if (!command || /[|&;<>`$]/.test(command)) return { error: "MCP stdio command must be a single program name." };
  return { transport: "stdio", command, args: (input.args ?? []).map(String) };
}

export type Grant = { agentId: string; connectorId: string; decision: "allow" | "deny" };

export function grantDecision(grants: Grant[], agentId: string, connectorId: string) {
  const row = grants.find((item) => item.agentId === agentId && item.connectorId === connectorId);
  return row?.decision ?? "deny";
}

export function providerReady(connector: ConnectorDef, env: Record<string, string | undefined>) {
  if (!connector.env) return true;
  return Boolean(env[connector.env]);
}

export type Draft = { channel: string; body: string; status: "held" | "sent" | "discarded" };

/** Email and chat messages stay drafts until the person presses Send. */
export function messageDraft(channel: string, body: string): Draft {
  return { channel, body, status: "held" };
}

export function updateDraft(draft: Draft, action: "send" | "edit" | "discard", body?: string): Draft {
  if (action === "discard") return { ...draft, status: "discarded" };
  if (action === "edit") return { ...draft, body: body ?? draft.body, status: "held" };
  return { ...draft, status: "sent" };
}

export function callRequest(to: string, keyPresent: boolean) {
  return {
    to,
    flagged: true,
    dial: false,
    approval: "pending" as const,
    reason: keyPresent ? "Approve before dialing. The call uses your own provider key." : "Add your phone-provider key before a call can be placed.",
  };
}

export function meetingRequest(url: string, keyPresent: boolean) {
  return {
    url,
    flagged: true,
    join: false,
    consent: "This meeting is being transcribed by a KibotAI bot for the person who invited it.",
    reason: keyPresent ? "Join only after you approve. The consent line is posted in the meeting." : "Add your meeting-bot key. Nothing joins until then.",
  };
}

export type RoutineRun = { at: string; fingerprint: string; quiet: boolean; summary: string };

export function recordRoutine(history: RoutineRun[], event: TriggerEvent, trigger: RoutineTrigger, fingerprint: string, summary: string, quiet: boolean) {
  if (!triggerMatches(trigger, event)) return { history, ran: false as const };
  const previous = history.at(-1)?.fingerprint ?? "";
  if (shouldStayQuiet(quiet, previous, fingerprint)) {
    const row = { at: new Date().toISOString(), fingerprint, quiet: true, summary: "Nothing new." };
    return { history: [...history, row].slice(-30), ran: false as const };
  }
  const row = { at: new Date().toISOString(), fingerprint, quiet: false, summary };
  return { history: [...history, row].slice(-30), ran: true as const };
}

export function codingCommand(root: string, command: string) {
  return { root, command, decision: classifyCommand(command, root) };
}

export function pullRequestDraft(repo: string, title: string, body: string): Draft {
  return messageDraft("github", `${repo}\n${title}\n${body}`);
}

export function mediaJob(kind: "image" | "video" | "understand" | "tts" | "stt", keyPresent: boolean) {
  return {
    kind,
    flagged: kind !== "image",
    ready: keyPresent,
    reason: keyPresent ? "Uses the multimodal or voice key you saved." : "Add a model key that supports this. Nothing is generated until then.",
  };
}

export function pageReport(title: string, points: { label: string; value: number }[]) {
  return { title, charts: points, share: "local" as const };
}

export function browserTask(kind: "shop" | "travel" | "track" | "subscriptions" | "purchase" | "booking") {
  const needsPay = kind === "purchase" || kind === "booking";
  return {
    kind,
    approval: needsPay ? ("pending" as const) : ("allow" as const),
    note: needsPay ? "A purchase or booking waits for an approval card. Card numbers stay in the vault." : "Search and carts stay in the browser. Checkout still asks.",
  };
}

export function vaultForModel(names: string[], secrets: string[]) {
  const shown = names.join(", ");
  return { shownToModel: names, leaks: promptLeaksSecret(shown, secrets) };
}
