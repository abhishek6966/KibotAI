"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge, Card, Field, InfoBanner, ShimmerLine, TextInput } from "@/components/ui/bits";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Select } from "@/components/ui/select";
import { ErrorBanner } from "@/components/ui/status";
import { BrandMark } from "@/components/brand/mark";

type Status = "setup" | "connect" | "connected" | "error";
type Row = { id: string; name: string; auth: string; status: Status; account: string; scopes: string[]; consoleUrl: string; decision: "allow" | "deny" };
type Agent = { id: string; name: string };

const CHIP: Record<Status, { label: string; tone: "neutral" | "amber" | "emerald" | "danger" }> = {
  setup: { label: "Not set up", tone: "neutral" },
  connect: { label: "Connect", tone: "amber" },
  connected: { label: "Connected", tone: "emerald" },
  error: { label: "Error", tone: "danger" },
};

export function ConnectorsSettings() {
  const [rows, setRows] = useState<Row[]>([]);
  const [agents, setAgents] = useState<Agent[]>([]);
  const [agentId, setAgentId] = useState("all");
  const [redirectUri, setRedirectUri] = useState("");
  const [setup, setSetup] = useState<Row | null>(null);
  const [clientId, setClientId] = useState("");
  const [clientSecret, setClientSecret] = useState("");
  const [url, setUrl] = useState("");
  const [header, setHeader] = useState("");
  const [notice, setNotice] = useState("");
  const [failed, setFailed] = useState(false);
  const [loading, setLoading] = useState(true);

  async function load(nextAgent = agentId) {
    setFailed(false);
    const query = nextAgent === "all" ? "" : nextAgent;
    const response = await fetch(`/api/connectors?agentId=${encodeURIComponent(query)}`);
    const body = await response.json();
    if (!response.ok) {
      setFailed(true);
      setLoading(false);
      return;
    }
    setRows(body.connectors ?? []);
    setRedirectUri(body.redirectUri ?? "");
    setLoading(false);
  }

  useEffect(() => {
    void fetch("/api/agents").then((response) => response.json()).then((body) => setAgents(body.agents ?? [])).catch(() => setAgents([]));
  }, []);
  useEffect(() => { void load(agentId); }, [agentId]);

  async function grant(connectorId: string, decision: "allow" | "deny") {
    const response = await fetch("/api/connectors", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ agentId: agentId === "all" ? "" : agentId, connectorId, decision, url, header }),
    });
    const body = await response.json();
    if (!response.ok) {
      setNotice(body.error || "That grant did not save.");
      return;
    }
    toast(decision === "allow" ? "Grant saved." : "Grant removed.");
    await load();
  }

  async function connect(id: string) {
    const response = await fetch("/api/oauth/start", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ connectorId: id }) });
    const body = await response.json();
    if (!response.ok) {
      setNotice(body.error || "Could not start sign-in.");
      return;
    }
    window.location.href = body.url;
  }

  return (
    <div className="grid gap-4">
      <div>
        <h1 className="text-3xl font-semibold tracking-tight">Connectors</h1>
        <p className="mt-2 max-w-2xl text-muted">Each account is connected with OAuth. Tokens stay encrypted on this machine. Agents only use a connector you grant, and writes stay drafts until you approve them.</p>
      </div>
      {failed ? <ErrorBanner code="server" onRetry={() => void load()} /> : null}
      {loading ? <Card><ShimmerLine /></Card> : rows.filter((row) => row.id !== "mcp").map((row) => (
        <Card key={row.id} className="grid gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <BrandMark id={row.id} />
            <div className="min-w-0 flex-1">
              <p className="font-medium">{row.name}</p>
              <p className="text-sm text-muted">{row.status === "connected" && row.account ? `Connected as ${row.account}` : row.auth}</p>
            </div>
            <Badge tone={CHIP[row.status].tone}>{row.status === "connected" && row.account ? `Connected as ${row.account}` : CHIP[row.status].label}</Badge>
            {row.status === "setup" ? <Button size="sm" onClick={() => { setSetup(row); setClientId(""); setClientSecret(""); }}>Set up</Button> : null}
            {row.status === "connect" || row.status === "error" ? <Button size="sm" onClick={() => void connect(row.id)}>Connect</Button> : null}
            {row.status === "connected" ? <Button size="sm" variant="secondary" onClick={async () => { const response = await fetch("/api/oauth/test", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ connectorId: row.id }) }); const body = await response.json(); setNotice(response.ok ? body.sample : body.error); }}>Test connection</Button> : null}
            {row.status === "connected" ? <Button size="sm" variant="danger" onClick={async () => { await fetch("/api/oauth/revoke", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ connectorId: row.id }) }); toast("Revoked at the provider."); await load(); }}>Revoke</Button> : null}
          </div>
          <details className="text-sm">
            <summary className="cursor-pointer text-muted">Per-agent grant</summary>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <Select label="Agent" value={agentId} onValueChange={setAgentId} options={[{ value: "all", label: "Every agent" }, ...agents.map((agent) => ({ value: agent.id, label: agent.name }))]} className="w-48" />
              <Badge tone={row.decision === "allow" ? "emerald" : "neutral"}>{row.decision === "allow" ? "Granted" : "Not granted"}</Badge>
              <Button size="sm" variant="secondary" onClick={() => void grant(row.id, "allow")}>Grant</Button>
              <Button size="sm" variant="ghost" onClick={() => void grant(row.id, "deny")}>Remove grant</Button>
            </div>
          </details>
        </Card>
      ))}
      <Card>
        <div className="flex items-center gap-3"><BrandMark id="mcp" /><h2 className="font-medium">MCP server</h2></div>
        <p className="mt-2 text-sm text-muted">An https URL plus an optional auth header, or a single program name for stdio through the Desktop Helper. No shell syntax.</p>
        <form className="mt-3 grid gap-3" onSubmit={async (event) => { event.preventDefault(); await grant("mcp", "allow"); setNotice("MCP server saved."); }}>
          <Field label="URL or program"><TextInput aria-label="MCP server" value={url} onChange={(event) => setUrl(event.target.value)} placeholder="https://example.com/mcp" /></Field>
          <Field label="Auth header" hint="Stored encrypted. Leave blank for a public server."><TextInput aria-label="MCP auth header" value={header} onChange={(event) => setHeader(event.target.value)} autoComplete="off" /></Field>
          <Button type="submit">Save MCP</Button>
        </form>
      </Card>
      {notice ? <InfoBanner>{notice}</InfoBanner> : null}
      <Dialog open={Boolean(setup)} onOpenChange={(open) => { if (!open) setSetup(null); }}>
        <DialogContent className="w-[min(520px,calc(100vw-24px))] p-6">
          <DialogTitle>Set up {setup?.name}</DialogTitle>
          {setup ? (
            <form className="mt-3 grid gap-3" onSubmit={async (event) => {
              event.preventDefault();
              const response = await fetch("/api/connectors/setup", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ connectorId: setup.id, clientId, clientSecret }) });
              const body = await response.json();
              if (!response.ok) { setNotice(body.error); return; }
              setSetup(null);
              toast("Client saved.");
              await load();
            }}>
              <p className="text-sm text-muted">Redirect URI</p>
              <p className="rounded-[var(--radius-control)] border border-line bg-sidebar px-3 py-2 text-sm">{redirectUri}</p>
              <a className="text-sm underline" href={setup.consoleUrl}>Open the developer console</a>
              <p className="text-sm text-muted">Scopes: {setup.scopes.join(", ") || "Set in the provider console."}</p>
              <Field label="Client ID"><TextInput value={clientId} onChange={(event) => setClientId(event.target.value)} autoComplete="off" /></Field>
              <Field label="Client secret"><TextInput type="password" value={clientSecret} onChange={(event) => setClientSecret(event.target.value)} autoComplete="off" /></Field>
              <Button type="submit">Save and continue</Button>
            </form>
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}
