"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Badge, Card, EmptyState, ShimmerLine } from "@/components/ui/bits";
import { ErrorBanner } from "@/components/ui/status";

const KEYS = [
  { id: "search", label: "Search" },
  { id: "history", label: "Chat history" },
  { id: "workspace", label: "Workspace read" },
  { id: "manage", label: "Create / edit / build" },
  { id: "document", label: "Document" },
  { id: "image", label: "Image" },
  { id: "slides", label: "Slides" },
  { id: "website", label: "Website" },
  { id: "delegate", label: "Delegate" },
  { id: "send", label: "Send" },
  { id: "delete", label: "Delete" },
  { id: "pay", label: "Pay" },
  { id: "submit", label: "Submit" },
  { id: "terminal", label: "Terminal" },
  { id: "projectFolders", label: "Project folders" },
] as const;

type Agent = { id: string; name: string; permissions?: Record<string, string> };
type Audit = { id: string; agentName: string; action: string; decision: string; detail: string; at: string };

export function PermissionsMatrix() {
  const [agents, setAgents] = useState<Agent[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [audit, setAudit] = useState<Audit[]>([]);

  async function load() {
    setFailed(false);
    const response = await fetch("/api/agents");
    const body = await response.json().catch(() => ({}));
    if (!response.ok) {
      setFailed(true);
      setLoading(false);
      return;
    }
    setAgents(body.agents ?? []);
    const log = await fetch("/api/audit").then((item) => item.json()).catch(() => ({ entries: [] }));
    setAudit(log.entries ?? []);
    setLoading(false);
  }

  useEffect(() => { void load(); }, []);

  async function revoke(id: string, key?: string) {
    const response = await fetch(`/api/agents/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(key ? { revoke: key } : { revokeAll: true }),
    });
    if (!response.ok) {
      setFailed(true);
      return;
    }
    await load();
  }

  async function setPermission(id: string, key: "workspace" | "manage" | "delete", value: "allow" | "ask" | "deny") {
    const response = await fetch(`/api/agents/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ permission: { key, value } }),
    });
    if (!response.ok) {
      setFailed(true);
      return;
    }
    await load();
  }

  return (
    <div className="grid gap-4">
      <div>
        <h1 className="text-3xl font-semibold tracking-tight">Agent permissions</h1>
        <p className="mt-2 max-w-2xl text-muted">Workspace reading is read-only. Create/edit/build and delete ask before every change by default; pre-approve either permission here for that agent. Revoke stays denied until re-enabled.</p>
      </div>
      {failed ? <ErrorBanner code="server" onRetry={() => void load()} /> : null}
      {loading ? <Card><ShimmerLine /></Card> : null}
      {!loading && !agents.length ? (
        <EmptyState title="No agents yet" body="Create an agent from Experts. Permissions show up here once one exists." action={<Button asChild><Link href="/agents/new">New agent</Link></Button>} />
      ) : null}
      {agents.length ? (
        <Card className="overflow-x-auto">
          <table className="w-full min-w-[640px] border-collapse text-sm">
            <thead>
              <tr>
                <th className="px-2 py-2 text-left font-medium">Permission</th>
                {agents.map((agent) => (
                  <th key={agent.id} className="px-2 py-2 text-left font-medium">
                    <span className="block">{agent.name}</span>
                    <Button size="sm" variant="danger" className="mt-1" onClick={() => void revoke(agent.id)}>Revoke all</Button>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {KEYS.map((key) => (
                <tr key={key.id} className="border-t border-line">
                  <th className="px-2 py-2 text-left font-normal">{key.label}</th>
                  {agents.map((agent) => {
                    const permission = agent.permissions?.[key.id];
                    const denied = permission === "deny";
                    const tone = denied ? "danger" : permission === "allow" ? "emerald" : "amber";
                    return (
                      <td key={agent.id} className="px-2 py-2">
                        <div className="flex items-center gap-2">
                          <Badge tone={tone}>{denied ? "Revoked" : permission === "allow" ? "Allowed" : "Asks"}</Badge>
                          {key.id === "manage" || key.id === "delete" ? (
                            <>
                              {denied ? (
                                <Button size="sm" variant="secondary" onClick={() => void setPermission(agent.id, key.id, "ask")}>Enable asks</Button>
                              ) : (
                                <>
                                  <Button size="sm" variant="secondary" onClick={() => void setPermission(agent.id, key.id, permission === "allow" ? "ask" : "allow")}>
                                    {permission === "allow" ? "Require approval" : "Pre-approve"}
                                  </Button>
                                  <Button size="sm" variant="ghost" onClick={() => void revoke(agent.id, key.id)}>Revoke</Button>
                                </>
                              )}
                            </>
                          ) : (
                            <Button size="sm" variant={denied ? "ghost" : "secondary"} disabled={denied} onClick={() => void revoke(agent.id, key.id)}>Revoke</Button>
                          )}
                        </div>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      ) : null}
      <Card>
        <h2 className="font-medium">Audit log</h2>
        {audit.length ? (
          <ul className="mt-3 divide-y divide-line text-sm">
            {audit.map((entry) => (
              <li key={entry.id} className="flex flex-wrap gap-3 py-2">
                <span className="text-muted">{entry.at.slice(0, 16).replace("T", " ")}</span>
                <span className="font-medium">{entry.agentName}</span>
                <span>{entry.action}</span>
                <Badge tone={entry.decision === "deny" ? "danger" : "neutral"}>{entry.decision}</Badge>
                <span className="text-muted">{entry.detail}</span>
              </li>
            ))}
          </ul>
        ) : <p className="mt-2 text-sm text-muted">No permission changes yet.</p>}
      </Card>
    </div>
  );
}
