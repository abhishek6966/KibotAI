import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { ChatThread } from "@/components/chat/thread";
import { jsonParse } from "@/lib/utils";

export default async function ChatPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const { id } = await params;
  const conversation = await prisma.conversation.findFirst({ where: { id, userId: user.id }, include: { messages: { orderBy: { createdAt: "asc" } } } });
  if (!conversation) notFound();
  return (
    <ChatThread
      conversationId={conversation.id}
      title={conversation.title}
      initial={conversation.messages.map((message) => ({
        id: message.id,
        role: message.role,
        content: message.content,
        provider: message.provider,
        modelId: message.modelId,
        attachments: jsonParse(message.attachmentsJson, []),
        createdAt: message.createdAt.toISOString(),
        replyToId: message.replyToId,
        quote: message.quote,
        reactions: jsonParse(message.reactions, []),
      }))}
    />
  );
}
