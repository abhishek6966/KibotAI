import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { browseCatalog } from "@/lib/catalog/browse";
import { apiUser, unauthorized } from "@/lib/server/http";
import { jsonParse } from "@/lib/utils";

export async function GET() {
  const user = await apiUser();
  if (!user) return unauthorized();
  const [keys, live] = await Promise.all([
    prisma.apiKey.findMany({ where: { userId: user.id, status: "active" }, select: { provider: true } }),
    prisma.cachedModel.findMany({ where: { userId: user.id }, orderBy: { displayName: "asc" } }),
  ]);
  const connected = new Set(keys.map((item) => item.provider));
  const catalog = browseCatalog().map((model) => ({
    ...model,
    needsKey: model.source === "openrouter" ? !connected.has("openrouter") : model.source === "huggingface" ? !connected.has("huggingface") : true,
  }));
  const connectedModels = live.map((row) => ({
    ref: `${row.provider}:${row.modelId}`,
    name: row.displayName,
    provider: row.provider,
    context: row.context,
    capabilities: jsonParse<string[]>(row.capabilities, ["chat"]),
    needsKey: false,
    source: "connected" as const,
  }));
  return NextResponse.json({
    models: [...connectedModels, ...catalog],
    counts: { openrouter: catalog.filter((item) => item.source === "openrouter").length, huggingface: catalog.filter((item) => item.source === "huggingface").length, connected: connectedModels.length },
  });
}
