"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Badge, Card, EmptyState } from "@/components/ui/bits";

type Draft = { channel: string; body: string; status: "held" | "sent" | "discarded" };

function pullRequestDraft(repo: string, title: string, body: string): Draft {
  return { channel: "github", body: `${repo}\n${title}\n${body}`, status: "held" };
}

function updateDraft(draft: Draft, action: "send" | "discard"): Draft {
  if (action === "discard") return { ...draft, status: "discarded" };
  return { ...draft, status: "sent" };
}

const TONE = { held: "amber", sent: "emerald", discarded: "neutral" } as const;

export function ProjectDesk({ files }: { files: { id: string; name: string; content: string }[] }) {
  const [draft, setDraft] = useState<Draft | null>(null);
  return (
    <Card className="mt-6">
      <h2 className="font-medium">Coding desk</h2>
      <p className="mt-2 text-sm text-muted">Tests run in the terminal above, inside this folder. A pull request stays a draft until you press Send.</p>
      {files.length ? (
        <ul className="mt-3 space-y-1 text-sm">{files.map((file) => <li key={file.id}>{file.name}</li>)}</ul>
      ) : (
        <div className="mt-4"><EmptyState title="No project files yet" body="Files you save into this project show up here. The pull request can still be drafted." /></div>
      )}
      <Button className="mt-4" size="sm" variant="secondary" onClick={() => setDraft(pullRequestDraft("this project", "Update from the agent", files.map((file) => file.name).join(", ") || "No files yet."))}>Draft pull request</Button>
      {draft ? (
        <Card className="mt-4">
          <div className="flex items-center justify-between gap-3">
            <p className="font-medium">GitHub</p>
            <Badge tone={TONE[draft.status]}>{draft.status}</Badge>
          </div>
          <p className="mt-2 whitespace-pre-wrap text-sm text-muted">{draft.body}</p>
          {draft.status === "held" ? (
            <div className="mt-3 flex gap-2">
              <Button size="sm" onClick={() => setDraft(updateDraft(draft, "send"))}>Send</Button>
              <Button size="sm" variant="ghost" onClick={() => setDraft(updateDraft(draft, "discard"))}>Discard</Button>
            </div>
          ) : null}
        </Card>
      ) : null}
    </Card>
  );
}
