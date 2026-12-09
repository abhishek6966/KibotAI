"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Badge, Card } from "@/components/ui/bits";

const ROWS = [
  { id: "kibotai-terminal", label: "Terminal", detail: "PTY commands on the paired machine. Read-only commands inside a project can run. Everything else asks." },
  { id: "kibotai-project-folders", label: "Project folders", detail: "Creating a project directory under a parent path you confirm." },
] as const;

export function PermissionRows() {
  const [revoked, setRevoked] = useState<Record<string, boolean>>({});
  useEffect(() => {
    setRevoked({ "kibotai-terminal": localStorage.getItem("kibotai-terminal") === "deny", "kibotai-project-folders": localStorage.getItem("kibotai-project-folders") === "deny" });
  }, []);
  return (
    <div className="mt-4 grid gap-3">
      <h2 className="font-medium">On this browser</h2>
      {ROWS.map((row) => (
        <Card key={row.id} className="flex flex-wrap items-center gap-3">
          <div className="min-w-0 flex-1">
            <p className="font-medium">{row.label}</p>
            <p className="mt-1 text-sm text-muted">{row.detail}</p>
          </div>
          <Badge tone={revoked[row.id] ? "danger" : "amber"}>{revoked[row.id] ? "Revoked" : "Asks first"}</Badge>
          <Button size="sm" variant={revoked[row.id] ? "ghost" : "secondary"} disabled={revoked[row.id]} onClick={() => { localStorage.setItem(row.id, "deny"); setRevoked((current) => ({ ...current, [row.id]: true })); }}>Revoke</Button>
        </Card>
      ))}
    </div>
  );
}
