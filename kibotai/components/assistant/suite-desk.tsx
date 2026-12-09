"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Badge, Card, Field, InfoBanner, TextArea } from "@/components/ui/bits";
import { ErrorBanner } from "@/components/ui/status";

type Draft = { channel: string; body: string; status: "held" | "sent" | "discarded" };

const TONE = { held: "amber", sent: "emerald", discarded: "neutral" } as const;

export function SuiteDesk() {
  const [body, setBody] = useState("The linen sample ships Friday.");
  const [draft, setDraft] = useState<Draft | null>(null);
  const [note, setNote] = useState("");
  const [failed, setFailed] = useState(false);

  async function post(payload: unknown) {
    setFailed(false);
    const response = await fetch("/api/assistant/actions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      setNote(data.error || "");
      setFailed(true);
      return null;
    }
    setNote(data.reason || data.call?.reason || data.meeting?.reason || data.task?.note || "");
    return data;
  }

  return (
    <Card className="mt-8">
      <h2 className="font-medium">Drafts, calls, and checkout</h2>
      <p className="mt-2 text-sm text-muted">Messages stay here until you press Send. Calls and purchases stay pending. Card numbers are never shown on this page.</p>
      <div className="mt-4">
        <Field label="Message">
          <TextArea value={body} onChange={(event) => setBody(event.target.value)} aria-label="Draft body" rows={3} />
        </Field>
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        <Button size="sm" variant="secondary" onClick={async () => { const data = await post({ kind: "draft", channel: "slack", body }); if (data?.draft) setDraft(data.draft); }}>Hold Slack draft</Button>
        <Button size="sm" variant="secondary" onClick={async () => { const data = await post({ kind: "call", to: "+15551212" }); setDraft(null); if (data) setNote(data.call.reason); }}>Request a call</Button>
        <Button size="sm" variant="secondary" onClick={async () => { const data = await post({ kind: "meeting", url: "https://meet.google.com/abc-defg-hij" }); if (data) setNote(`${data.meeting.consent} ${data.meeting.reason}`); }}>Prepare a meeting</Button>
        <Button size="sm" variant="secondary" onClick={async () => { const data = await post({ kind: "browser", task: "purchase" }); if (data) setNote(data.task.note); }}>Review a purchase</Button>
      </div>
      {draft ? (
        <Card className="mt-4">
          <div className="flex items-center justify-between gap-3">
            <p className="font-medium capitalize">{draft.channel}</p>
            <Badge tone={TONE[draft.status]}>{draft.status}</Badge>
          </div>
          <p className="mt-2 text-sm">{draft.body}</p>
          {draft.status === "held" ? (
            <div className="mt-3 flex flex-wrap gap-2">
              <Button size="sm" onClick={async () => { const data = await post({ kind: "draft-action", draft, action: "send" }); if (data?.draft) setDraft(data.draft); }}>Send</Button>
              <Button size="sm" variant="secondary" onClick={async () => { const data = await post({ kind: "draft-action", draft, action: "edit", body: `${draft.body} (edited)` }); if (data?.draft) setDraft(data.draft); }}>Edit</Button>
              <Button size="sm" variant="ghost" onClick={async () => { const data = await post({ kind: "draft-action", draft, action: "discard" }); if (data?.draft) setDraft(data.draft); }}>Discard</Button>
            </div>
          ) : null}
        </Card>
      ) : null}
      {failed ? <div className="mt-4"><ErrorBanner code="server" detail={note} onRetry={() => setFailed(false)} /></div> : null}
      {!failed && note ? <div className="mt-4"><InfoBanner>{note}</InfoBanner></div> : null}
    </Card>
  );
}
