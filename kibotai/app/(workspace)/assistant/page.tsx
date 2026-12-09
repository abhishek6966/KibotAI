import Link from "next/link";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { assistantCapabilities } from "@/lib/skills/assistant";
import { hasCapability, loadModels } from "@/lib/server/store";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/bits";
import { SuiteDesk } from "@/components/assistant/suite-desk";

export default async function AssistantPage() {
  const user = await requireUser();
  const [models, routines] = await Promise.all([
    loadModels(user.id),
    prisma.routine.count({ where: { userId: user.id } }),
  ]);
  const cards = assistantCapabilities({
    chat: hasCapability(models, "chat"),
    image: hasCapability(models, "image"),
    video: hasCapability(models, "video"),
    routines,
  });

  return (
    <div className="mx-auto max-w-5xl px-4 py-8">
      <h1 className="text-3xl font-semibold tracking-tight">Assistant</h1>
      <p className="mt-2 max-w-2xl text-muted">
        What this workspace can do with connectors, routines, drafts, media, and meetings. This is a map of the studios you already have.
      </p>
      <div className="mt-6 grid gap-4 md:grid-cols-2">
        {cards.map((card) => (
          <Card key={card.id} className="flex flex-col">
            <h2 className="font-medium">{card.title}</h2>
            <p className="mt-3 text-sm">
              <span className="font-medium">Today. </span>
              {card.today}
            </p>
            <p className="mt-2 text-sm text-muted">
              <span className="font-medium text-ink">Still needs. </span>
              {card.needs}
            </p>
            {card.links.length ? (
              <ul className="mt-4 flex flex-wrap gap-x-4 gap-y-2">
                {card.links.map((link) => (
                  <li key={link.href + link.label}>
                    <Button size="sm" variant="ghost" asChild>
                      <Link href={link.href}>{link.label}</Link>
                    </Button>
                  </li>
                ))}
              </ul>
            ) : null}
          </Card>
        ))}
      </div>
      <SuiteDesk />
    </div>
  );
}
