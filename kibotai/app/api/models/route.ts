import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { USE_CASES } from "@/lib/providers/types";
import { apiUser, fail, unauthorized } from "@/lib/server/http";
import { loadAssignments, loadModels } from "@/lib/server/store";

export async function GET() {
  const user = await apiUser();
  if (!user) return unauthorized();
  const [models, assignments] = await Promise.all([loadModels(user.id), loadAssignments(user.id)]);
  return NextResponse.json({
    models: models.map((model) => ({
      ref: `${model.provider}:${model.modelId}`,
      provider: model.provider,
      modelId: model.modelId,
      name: model.displayName,
      capabilities: model.capabilities,
      speed: model.speed,
      cost: model.cost,
      context: model.context ?? null,
    })),
    assignments,
  });
}

const schema = z.object({
  useCase: z.enum(USE_CASES),
  modelRef: z.string().min(3).max(200),
});

export async function PUT(request: Request) {
  const user = await apiUser();
  if (!user) return unauthorized();
  try {
    const body = schema.parse(await request.json());
    if (body.modelRef !== "auto") {
      const [provider, ...rest] = body.modelRef.split(":");
      const modelId = rest.join(":");
      const found = await prisma.cachedModel.findFirst({ where: { userId: user.id, provider, modelId } });
      if (!found) return NextResponse.json({ error: "That model is not on this account." }, { status: 400 });
    }
    await prisma.modelAssignment.upsert({
      where: { userId_useCase: { userId: user.id, useCase: body.useCase } },
      update: { modelRef: body.modelRef, locked: body.modelRef !== "auto" },
      create: { userId: user.id, useCase: body.useCase, modelRef: body.modelRef, locked: body.modelRef !== "auto" },
    });
    return NextResponse.json({ ok: true });
  } catch (error) {
    return fail(error);
  }
}
