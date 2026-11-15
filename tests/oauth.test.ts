import { describe, expect, it } from "vitest";
import { authorizeUrl, codeChallenge, exchangeToken, parseTokenResponse, providerFor, readState, revokeToken, shouldRefresh, signState } from "@/lib/oauth/flow";

const secret = "test-secret-test-secret-test-secret";

describe("oauth", () => {
  it("signs state and rejects a tampered callback", () => {
    const token = signState({ userId: "u", connectorId: "gmail", verifier: "abc", exp: Date.now() + 1000 }, secret);
    const read = readState(token, secret);
    expect("state" in read && read.state.connectorId).toBe("gmail");
    expect("error" in readState(`${token}x`, secret)).toBe(true);
  });

  it("builds a PKCE authorize URL and exchanges a mocked code", async () => {
    const provider = providerFor("gmail")!;
    const url = new URL(authorizeUrl(provider, { clientId: "cid", redirectUri: "http://127.0.0.1/api/oauth/callback", state: "s", verifier: "verifier" }));
    expect(url.searchParams.get("code_challenge")).toBe(codeChallenge("verifier"));
    expect(url.searchParams.get("code_challenge_method")).toBe("S256");
    const bundle = await exchangeToken(provider, { clientId: "cid", clientSecret: "sec", code: "code", redirectUri: "http://127.0.0.1/cb", verifier: "verifier" }, async () => ({
      ok: true,
      json: async () => ({ access_token: "ya", refresh_token: "yr", expires_in: 30 }),
    }));
    expect("accessToken" in bundle && bundle.accessToken).toBe("ya");
    expect(shouldRefresh(Date.now() + 10_000)).toBe(true);
  });

  it("refreshes and revokes through the provider", async () => {
    const provider = providerFor("slack")!;
    const calls: string[] = [];
    const refreshed = await exchangeToken(provider, { clientId: "c", clientSecret: "s", refreshToken: "r", redirectUri: "http://127.0.0.1/cb" }, async (url) => {
      calls.push(url);
      return { ok: true, json: async () => ({ access_token: "new" }) };
    });
    expect("accessToken" in refreshed && refreshed.accessToken).toBe("new");
    const revoked = await revokeToken(provider, "new", async (url) => {
      calls.push(url);
      return { ok: true, json: async () => ({}) };
    });
    expect(revoked.ok).toBe(true);
    expect(calls.some((item) => item.includes("revoke"))).toBe(true);
    expect("error" in parseTokenResponse({ error: "access_denied" })).toBe(true);
  });
});
