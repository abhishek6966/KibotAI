import { describe, expect, it } from "vitest";
import { probeProvider, type ProbeKind } from "@/lib/providers/connection-test";

const live = process.env.LIVE_PROVIDERS === "1";

describe.skipIf(!live)("live provider connections", () => {
  const key = process.env.LIVE_PROVIDER_KEY || "";
  const endpoint = process.env.LIVE_PROVIDER_URL || "";

  it("calls the configured provider for real", async () => {
    const kind = (process.env.LIVE_PROVIDER_KIND || "llm") as ProbeKind;
    const result = await probeProvider({ kind, endpoint, key });
    expect(result.ok, result.detail).toBe(true);
  });
});
