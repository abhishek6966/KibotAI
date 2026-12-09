"use client";

import { ErrorPage } from "@/components/ui/status";

export default function RootError({ reset }: { error: Error; reset: () => void }) {
  return <ErrorPage code="server" onRetry={reset} />;
}
