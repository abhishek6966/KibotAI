"use client";

import Link from "next/link";
import type { SendFailure } from "@/lib/agents/send-error";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/bits";

export function SendFailureCard({
  failure,
  onRetry,
  disabled = false,
}: {
  failure: SendFailure;
  onRetry?: () => void;
  disabled?: boolean;
}) {
  return (
    <div role="alert">
      <Card className="border-danger/30 bg-danger/10">
        <p className="font-medium">{failure.title}</p>
        <p className="mt-1 text-sm text-muted">{failure.detail}</p>
        <div className="mt-3 flex flex-wrap gap-2">
          {onRetry ? <Button size="sm" onClick={onRetry} disabled={disabled}>Retry</Button> : null}
          {failure.settings ? <Button size="sm" variant="secondary" asChild><Link href="/settings/keys">Open Settings</Link></Button> : null}
        </div>
      </Card>
    </div>
  );
}
