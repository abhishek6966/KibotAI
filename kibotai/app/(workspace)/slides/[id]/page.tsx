import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { DesignedDeckEditor } from "@/components/studios/designed-deck-editor";
import { ContentPlanEditor } from "@/components/studios/content-plan-editor";
import { designDeckLocal } from "@/lib/slides/engine/local";
import { restoreDesignedDeck } from "@/lib/slides/engine/sanitize";
import { parseContentPlan } from "@/lib/slides/content-plan";

export default async function DeckPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const { id } = await params;
  const deck = await prisma.deck.findFirst({ where: { id, userId: user.id } });
  if (!deck) notFound();
  if (deck.status === "plan" && deck.planJson) {
    const plan = parseContentPlan(JSON.parse(deck.planJson));
    if (plan) return <ContentPlanEditor id={deck.id} initial={plan} />;
  }
  const fallback = designDeckLocal({ prompt: deck.prompt, tone: deck.tone, theme: deck.theme, count: deck.count });
  const initial = restoreDesignedDeck(deck.outlineJson, fallback);
  return <DesignedDeckEditor id={deck.id} title={deck.title} prompt={deck.prompt} initial={initial} />;
}
