import { NextResponse } from "next/server";
import { z } from "zod";
import { buildChatFile } from "@/lib/chat/build-file";
import { apiUser, fail, unauthorized } from "@/lib/server/http";

const schema = z.object({
  content: z.string().min(1).max(20000),
  format: z.enum(["docx", "pdf", "xlsx", "pptx"]),
  title: z.string().max(80).optional(),
});

export async function POST(request: Request) {
  const user = await apiUser();
  if (!user) return unauthorized();
  try {
    const body = schema.parse(await request.json());
    return NextResponse.json(await buildChatFile(user.id, body.content, body.format, body.title));
  } catch (error) {
    return fail(error);
  }
}
