import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { assistantCapabilities } from "@/lib/skills/assistant";
import { apiUser, fail, unauthorized } from "@/lib/server/http";
import { hasCapability, loadModels } from "@/lib/server/store";

export async function GET() {
  const user = await apiUser();
  if (!user) return unauthorized();
  try {
    const [models, routines] = await Promise.all([
      loadModels(user.id),
      prisma.routine.count({ where: { userId: user.id } }),
    ]);
    return NextResponse.json({
      capabilities: assistantCapabilities({
        chat: hasCapability(models, "chat"),
        image: hasCapability(models, "image"),
        video: hasCapability(models, "video"),
        routines,
      }),
    });
  } catch (error) {
    return fail(error);
  }
}
