import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";

export type OAuthProvider = {
  id: string;
  connectorId: string;
  name: string;
  authorize: string;
  token: string;
  revoke?: string;
  scopes: string[];
  consoleUrl: string;
  testUrl: string;
  /** Extra authorize query pairs, such as Google incremental consent. */
  extra?: Record<string, string>;
};

export const OAUTH_PROVIDERS: OAuthProvider[] = [
  { id: "google", connectorId: "gmail", name: "Gmail", authorize: "https://accounts.google.com/o/oauth2/v2/auth", token: "https://oauth2.googleapis.com/token", revoke: "https://oauth2.googleapis.com/revoke", scopes: ["https://www.googleapis.com/auth/gmail.readonly"], consoleUrl: "https://console.cloud.google.com/apis/credentials", testUrl: "https://gmail.googleapis.com/gmail/v1/users/me/messages?maxResults=1", extra: { access_type: "offline", prompt: "consent", include_granted_scopes: "true" } },
  { id: "google", connectorId: "gcal", name: "Google Calendar", authorize: "https://accounts.google.com/o/oauth2/v2/auth", token: "https://oauth2.googleapis.com/token", revoke: "https://oauth2.googleapis.com/revoke", scopes: ["https://www.googleapis.com/auth/calendar.readonly"], consoleUrl: "https://console.cloud.google.com/apis/credentials", testUrl: "https://www.googleapis.com/calendar/v3/users/me/calendarList?maxResults=1", extra: { access_type: "offline", prompt: "consent", include_granted_scopes: "true" } },
  { id: "google", connectorId: "drive", name: "Google Drive", authorize: "https://accounts.google.com/o/oauth2/v2/auth", token: "https://oauth2.googleapis.com/token", revoke: "https://oauth2.googleapis.com/revoke", scopes: ["https://www.googleapis.com/auth/drive.readonly"], consoleUrl: "https://console.cloud.google.com/apis/credentials", testUrl: "https://www.googleapis.com/drive/v3/files?pageSize=1&fields=files(id,name)", extra: { access_type: "offline", prompt: "consent", include_granted_scopes: "true" } },
  { id: "google", connectorId: "gsheets", name: "Google Sheets", authorize: "https://accounts.google.com/o/oauth2/v2/auth", token: "https://oauth2.googleapis.com/token", revoke: "https://oauth2.googleapis.com/revoke", scopes: ["https://www.googleapis.com/auth/spreadsheets.readonly", "https://www.googleapis.com/auth/drive.readonly"], consoleUrl: "https://console.cloud.google.com/apis/credentials", testUrl: "https://www.googleapis.com/drive/v3/files?pageSize=1&q=mimeType%3D'application%2Fvnd.google-apps.spreadsheet'&fields=files(id,name)", extra: { access_type: "offline", prompt: "consent", include_granted_scopes: "true" } },
  { id: "notion", connectorId: "notion", name: "Notion", authorize: "https://api.notion.com/v1/oauth/authorize", token: "https://api.notion.com/v1/oauth/token", scopes: [], consoleUrl: "https://www.notion.so/my-integrations", testUrl: "https://api.notion.com/v1/users/me", extra: { owner: "user" } },
  { id: "slack", connectorId: "slack", name: "Slack", authorize: "https://slack.com/oauth/v2/authorize", token: "https://slack.com/api/oauth.v2.access", revoke: "https://slack.com/api/auth.revoke", scopes: ["channels:read", "chat:write"], consoleUrl: "https://api.slack.com/apps", testUrl: "https://slack.com/api/auth.test" },
  { id: "github", connectorId: "github", name: "GitHub", authorize: "https://github.com/login/oauth/authorize", token: "https://github.com/login/oauth/access_token", scopes: ["repo", "read:user"], consoleUrl: "https://github.com/settings/developers", testUrl: "https://api.github.com/user" },
  { id: "figma", connectorId: "figma", name: "Figma", authorize: "https://www.figma.com/oauth", token: "https://api.figma.com/v1/oauth/token", scopes: ["files:read"], consoleUrl: "https://www.figma.com/developers/apps", testUrl: "https://api.figma.com/v1/me" },
  { id: "canva", connectorId: "canva", name: "Canva", authorize: "https://www.canva.com/api/oauth/authorize", token: "https://api.canva.com/rest/v1/oauth/token", scopes: ["design:meta:read"], consoleUrl: "https://www.canva.com/developers/", testUrl: "https://api.canva.com/rest/v1/users/me" },
  { id: "microsoft", connectorId: "outlook", name: "Outlook", authorize: "https://login.microsoftonline.com/common/oauth2/v2.0/authorize", token: "https://login.microsoftonline.com/common/oauth2/v2.0/token", scopes: ["offline_access", "User.Read", "Mail.Read"], consoleUrl: "https://portal.azure.com/#view/Microsoft_AAD_RegisteredApps/ApplicationsListBlade", testUrl: "https://graph.microsoft.com/v1.0/me/messages?$top=1" },
];

export function providerFor(connectorId: string) {
  return OAUTH_PROVIDERS.find((item) => item.connectorId === connectorId) ?? null;
}

export function codeVerifier() {
  return randomBytes(32).toString("base64url");
}

export function codeChallenge(verifier: string) {
  return createHash("sha256").update(verifier).digest("base64url");
}

export type OAuthState = { userId: string; connectorId: string; verifier: string; exp: number };

export function signState(state: OAuthState, secret: string) {
  const body = Buffer.from(JSON.stringify(state)).toString("base64url");
  const sig = createHmac("sha256", secret).update(body).digest("base64url");
  return `${body}.${sig}`;
}

export function readState(token: string, secret: string, now = Date.now()): { error: string } | { state: OAuthState } {
  const [body, sig] = token.split(".");
  if (!body || !sig) return { error: "That sign-in attempt is not valid." };
  const expected = createHmac("sha256", secret).update(body).digest("base64url");
  const left = Buffer.from(sig);
  const right = Buffer.from(expected);
  if (left.length !== right.length || !timingSafeEqual(left, right)) return { error: "That sign-in attempt is not valid." };
  const parsed = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as OAuthState;
  if (!parsed.exp || parsed.exp < now) return { error: "That sign-in attempt expired. Start again." };
  return { state: parsed };
}

export function authorizeUrl(provider: OAuthProvider, input: { clientId: string; redirectUri: string; state: string; verifier: string }) {
  const url = new URL(provider.authorize);
  url.searchParams.set("client_id", input.clientId);
  url.searchParams.set("redirect_uri", input.redirectUri);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("state", input.state);
  url.searchParams.set("code_challenge", codeChallenge(input.verifier));
  url.searchParams.set("code_challenge_method", "S256");
  if (provider.scopes.length) url.searchParams.set("scope", provider.scopes.join(" "));
  for (const [key, value] of Object.entries(provider.extra ?? {})) url.searchParams.set(key, value);
  return url.toString();
}

export type TokenBundle = { accessToken: string; refreshToken: string; expiresAt: number | null; scope: string; account: string };

export function parseTokenResponse(payload: unknown, now = Date.now()): TokenBundle | { error: string } {
  const body = payload as { access_token?: string; refresh_token?: string; expires_in?: number; scope?: string; authed_user?: { id?: string }; team?: { name?: string }; ok?: boolean; error?: string };
  if (!body || body.ok === false || body.error || !body.access_token) return { error: body?.error || "The provider did not return a token." };
  return {
    accessToken: body.access_token,
    refreshToken: body.refresh_token || "",
    expiresAt: body.expires_in ? now + body.expires_in * 1000 : null,
    scope: body.scope || "",
    account: body.team?.name || body.authed_user?.id || "",
  };
}

export function tokenRequest(provider: OAuthProvider, input: { clientId: string; clientSecret: string; code?: string; refreshToken?: string; redirectUri: string; verifier?: string }) {
  const body = new URLSearchParams();
  body.set("client_id", input.clientId);
  body.set("client_secret", input.clientSecret);
  body.set("redirect_uri", input.redirectUri);
  if (input.refreshToken) {
    body.set("grant_type", "refresh_token");
    body.set("refresh_token", input.refreshToken);
  } else {
    body.set("grant_type", "authorization_code");
    body.set("code", input.code || "");
    if (input.verifier) body.set("code_verifier", input.verifier);
  }
  return { url: provider.token, body };
}

export function revokeRequest(provider: OAuthProvider, token: string) {
  if (!provider.revoke) return null;
  return { url: provider.revoke, body: new URLSearchParams({ token }) };
}

export function shouldRefresh(expiresAt: number | null, now = Date.now()) {
  if (!expiresAt) return false;
  return expiresAt - now < 60_000;
}

type FetchLike = (url: string, init?: RequestInit) => Promise<{ ok: boolean; json: () => Promise<unknown> }>;

export async function exchangeToken(provider: OAuthProvider, input: { clientId: string; clientSecret: string; code?: string; refreshToken?: string; redirectUri: string; verifier?: string }, fetchImpl: FetchLike = fetch) {
  const request = tokenRequest(provider, input);
  const response = await fetchImpl(request.url, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded", accept: "application/json" },
    body: request.body,
  });
  return parseTokenResponse(await response.json());
}

export async function revokeToken(provider: OAuthProvider, token: string, fetchImpl: FetchLike = fetch) {
  const request = revokeRequest(provider, token);
  if (!request) return { ok: true, localOnly: true as const };
  const response = await fetchImpl(request.url, { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: request.body });
  return { ok: response.ok, localOnly: false as const };
}
