import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { encryptSecret, keyHint, publicKeyView } from "@/lib/crypto";
import { PROVIDERS } from "@/lib/providers/catalog";
import { packCredential } from "@/lib/providers/credential";
import { classifyAll } from "@/lib/providers/assign";
import { ChooseProviderError, keyErrorCard, resolveKey } from "@/lib/providers/keys";
import { ProviderError, type ProviderId } from "@/lib/providers/types";
import { apiUser, fail, unauthorized } from "@/lib/server/http";
import { loadAssignments, refreshAssignments } from "@/lib/server/store";

const schema = z.object({
  key: z.string().trim().min(1).max(20_000),
  label: z.string().trim().max(80).optional(),
  provider: z.string().trim().max(40).optional(),
  baseUrl: z.string().trim().max(300).optional(),
  region: z.string().trim().max(40).optional(),
  secret: z.string().trim().max(200).optional(),
  probeLikely: z.boolean().optional(),
});

export async function GET() {
  const user = await apiUser();
  if (!user) return unauthorized();
  const keys = await prisma.apiKey.findMany({ where: { userId: user.id }, orderBy: { createdAt: "asc" } });
  return NextResponse.json({ keys: keys.map(publicKeyView) });
}

export async function POST(request: Request) {
  const user = await apiUser();
  if (!user) return unauthorized();
  try {
    const body = schema.parse(await request.json());
    const provider = body.provider && body.provider in PROVIDERS ? (body.provider as ProviderId) : undefined;
    const resolved = await resolveKey(body.key, fetch, {
      provider,
      baseUrl: body.baseUrl,
      region: body.region,
      secret: body.secret,
      probeLikely: body.probeLikely,
    });
    const stored = packCredential({ key: body.key.trim(), baseUrl: body.baseUrl, region: body.region, secret: body.secret });
    const classified = classifyAll(resolved.provider, resolved.models);
    await prisma.apiKey.upsert({
      where: { userId_provider: { userId: user.id, provider: resolved.provider } },
      update: {
        ciphertext: encryptSecret(stored),
        hint: keyHint(body.key),
        label: body.label || PROVIDERS[resolved.provider].label,
        status: "active",
        lastChecked: new Date(),
      },
      create: {
        userId: user.id,
        provider: resolved.provider,
        label: body.label || PROVIDERS[resolved.provider].label,
        hint: keyHint(body.key),
        ciphertext: encryptSecret(stored),
        status: "active",
        lastChecked: new Date(),
      },
    });
    await prisma.cachedModel.deleteMany({ where: { userId: user.id, provider: resolved.provider } });
    if (classified.length) {
      await prisma.cachedModel.createMany({
        data: classified.map((model) => ({
          userId: user.id,
          provider: model.provider,
          modelId: model.modelId,
          displayName: model.displayName,
          capabilities: JSON.stringify(model.capabilities),
          speed: model.speed,
          cost: model.cost,
          context: model.context ?? null,
        })),
      });
    }
    const all = await prisma.cachedModel.findMany({ where: { userId: user.id } });
    await refreshAssignments(
      user.id,
      all.map((row) => ({
        provider: row.provider as typeof resolved.provider,
        modelId: row.modelId,
        displayName: row.displayName,
        capabilities: JSON.parse(row.capabilities),
        speed: row.speed as "fast",
        cost: row.cost as "low",
        context: row.context ?? undefined,
      })),
    );
    if (!user.onboarded) await prisma.user.update({ where: { id: user.id }, data: { onboarded: true } });
    const assignments = await loadAssignments(user.id);
    return NextResponse.json({
      provider: resolved.provider,
      label: PROVIDERS[resolved.provider].label,
      hint: keyHint(body.key),
      modelCount: classified.length,
      models: classified.map((model) => ({
        id: `${model.provider}:${model.modelId}`,
        name: model.displayName,
        capabilities: model.capabilities,
        speed: model.speed,
        cost: model.cost,
      })),
      assignments,
    });
  } catch (error) {
    if (error instanceof ChooseProviderError) {
      return NextResponse.json({ code: "choose_provider", error: error.message, providers: error.providers }, { status: 409 });
    }
    if (error instanceof ProviderError) {
      const card = keyErrorCard(error.provider, error.status);
      return NextResponse.json({ code: "invalid_key", error: card.title, ...card }, { status: error.status || 400 });
    }
    return fail(error, 400);
  }
}
