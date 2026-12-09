import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { CompareView } from "@/components/chat/compare-view";

export default async function CompareThreadPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const { id } = await params;
  const conversation = await prisma.conversation.findFirst({ where: { id, userId: user.id }, include: { messages: { orderBy: { createdAt: "asc" } } } });
  if (!conversation) notFound();
  const prompt = conversation.messages.find((message) => message.role === "user")?.content ?? "";
  const columns = conversation.messages.filter((message) => message.role === "assistant").map((message) => ({
    ref: `${message.provider}:${message.modelId}`,
    provider: message.provider ?? "openai",
    modelId: message.modelId ?? "",
    name: message.modelId ?? "Model",
    text: message.content,
    done: true,
  }));
  return <CompareView conversationId={conversation.id} prompt={prompt} initial={columns} debate={conversation.kind === "debate"} />;
}
