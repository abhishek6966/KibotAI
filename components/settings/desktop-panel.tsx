"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Badge, Card, EmptyState, Field, InfoBanner, ShimmerLine, TextInput, Toggle } from "@/components/ui/bits";
import { ErrorBanner } from "@/components/ui/status";

type Status = {
  desktop?: boolean;
  launchAtStartup?: boolean;
  shortcut?: string;
  dataDir?: string;
  server?: string;
  message?: string;
  needsApproval?: boolean;
  ok?: boolean;
};

export function DesktopSettings() {
  const [status, setStatus] = useState<Status | null>(null);
  const [failed, setFailed] = useState(false);
  const [notice, setNotice] = useState("");
  const [url, setUrl] = useState("https://example.com");
  const [pendingChrome, setPendingChrome] = useState(false);

  async function load() {
    setFailed(false);
    const response = await fetch("/api/desktop");
    const body = await response.json().catch(() => ({}));
    if (!response.ok) {
      setFailed(true);
      return;
    }
    setStatus(body);
  }

  useEffect(() => { void load(); }, []);

  async function act(payload: Record<string, unknown>) {
    const response = await fetch("/api/desktop", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const body = await response.json().catch(() => ({}));
    if (!response.ok) {
      setNotice(body.error || "That desktop action did not run.");
      return body;
    }
    setNotice(body.message || "");
    return body;
  }

  if (!status) return <Card><ShimmerLine /></Card>;
  if (failed) return <ErrorBanner code="server" onRetry={() => void load()} />;

  return (
    <div className="grid gap-4">
      <div>
        <h1 className="text-3xl font-semibold tracking-tight">Desktop</h1>
        <p className="mt-2 max-w-2xl text-muted">The installed app keeps agents and routines running from the tray when the window is closed. Files, the terminal, and Chrome use the same approval cards as the rest of KibotAI. There is no pairing code.</p>
      </div>
      {!status.desktop ? (
        <EmptyState title="This is the browser" body="Launch at startup, the tray, and Chrome control are part of the KibotAI desktop app. The server on this machine still runs the studios." />
      ) : (
        <>
          <Card className="grid gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone="emerald">Agents running</Badge>
              <Badge tone="neutral">{status.shortcut || "CommandOrControl+Alt+K"}</Badge>
            </div>
            <p className="text-sm text-muted">Data stays in {status.dataDir}. The global shortcut opens chat. Closing the window leaves the tray process up.</p>
            <div className="flex items-center gap-3">
              <Toggle checked={Boolean(status.launchAtStartup)} onCheckedChange={async (enabled) => { await act({ action: "startup", enabled }); setStatus((current) => ({ ...current, launchAtStartup: enabled })); }} label="Launch at startup" />
              <span className="text-sm">Launch at startup</span>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button size="sm" variant="secondary" onClick={() => void act({ action: "open", path: "/home" })}>Open chat</Button>
              <Button size="sm" variant="secondary" onClick={() => void act({ action: "notify", title: "KibotAI", body: "Agents keep running in the tray." })}>Test notification</Button>
            </div>
          </Card>
          <Card>
            <Field label="Open in Chrome" hint="Nothing opens until you approve it. Card numbers are never part of this request.">
              <TextInput aria-label="Chrome URL" value={url} onChange={(event) => setUrl(event.target.value)} />
            </Field>
            <div className="mt-3 flex flex-wrap gap-2">
              <Button size="sm" variant="secondary" onClick={async () => { const body = await act({ action: "chrome", url, approved: false }); setPendingChrome(Boolean(body.needsApproval)); }}>Review Chrome</Button>
              {pendingChrome ? <Button size="sm" onClick={async () => { await act({ action: "chrome", url, approved: true }); setPendingChrome(false); }}>Approve once</Button> : null}
            </div>
          </Card>
        </>
      )}
      {notice ? <InfoBanner>{notice}</InfoBanner> : null}
    </div>
  );
}
