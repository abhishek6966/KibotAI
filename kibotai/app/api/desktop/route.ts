import { NextResponse } from "next/server";
import { z } from "zod";
import { apiUser, fail, unauthorized } from "@/lib/server/http";
import { blocksLocalShell } from "@/lib/runtime/hosted";

const schema = z.object({
  action: z.enum(["startup", "notify", "open", "chrome", "read", "write", "command"]),
  enabled: z.boolean().optional(),
  title: z.string().max(80).optional(),
  body: z.string().max(240).optional(),
  path: z.string().max(120).optional(),
  url: z.string().max(500).optional(),
  target: z.string().max(500).optional(),
  text: z.string().max(20000).optional(),
  command: z.string().max(400).optional(),
  root: z.string().max(500).optional(),
  approved: z.boolean().optional(),
});

function hostEnv() {
  if (blocksLocalShell()) return null;
  const url = process.env.KIBOTAI_HOST_URL;
  const token = process.env.KIBOTAI_HOST_TOKEN;
  if (!url || !token) return null;
  return { url, token };
}

async function host(path: string, init?: RequestInit) {
  const env = hostEnv();
  if (!env) return null;
  const response = await fetch(`${env.url}${path}`, {
    ...init,
    headers: { authorization: `Bearer ${env.token}`, "content-type": "application/json", ...(init?.headers || {}) },
  });
  return response.json();
}

export async function GET() {
  const user = await apiUser();
  if (!user) return unauthorized();
  if (!hostEnv()) return NextResponse.json({ desktop: false });
  try {
    const status = await host("/status");
    return NextResponse.json({ desktop: true, ...status });
  } catch (error) {
    return fail(error);
  }
}

export async function POST(request: Request) {
  const user = await apiUser();
  if (!user) return unauthorized();
  if (!hostEnv()) return NextResponse.json({ desktop: false, message: "Desktop controls are in the KibotAI app." }, { status: 409 });
  try {
    const body = schema.parse(await request.json());
    const result = await host("/action", { method: "POST", body: JSON.stringify(body) });
    return NextResponse.json({ desktop: true, ...result });
  } catch (error) {
    return fail(error);
  }
}
