import "server-only";

import { prisma } from "@/lib/db";
import { estimateTokens } from "@/lib/utils";
import type { DesignedDeck } from "@/lib/slides/engine/types";

export async function persistDesignedDeck(userId: string, prompt: string, designed: DesignedDeck, size = "Standard") {
  return prisma.$transaction(async (tx) => {
    const deck = await tx.deck.create({
      data: {
        userId,
        title: designed.title,
        prompt,
        tone: designed.tone,
        theme: designed.theme,
        size,
        count: designed.slides.length,
        outlineJson: JSON.stringify(designed),
        status: "ready",
      },
    });
    await tx.libraryItem.create({
      data: {
        userId,
        kind: "deck",
        title: deck.title,
        href: `/slides/${deck.id}`,
        refId: deck.id,
        metaJson: JSON.stringify({ tokens: estimateTokens(prompt) * designed.slides.length, tier: designed.tier }),
      },
    });
    return deck;
  });
}
