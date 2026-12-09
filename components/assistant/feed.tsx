"use client";

import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/bits";
import { chooseQuestion, decideApproval, type FeedCard } from "@/lib/assistant/cards";

export function AgentFeed({
  cards,
  onChange,
}: {
  cards: FeedCard[];
  onChange: (cards: FeedCard[]) => void;
}) {
  if (!cards.length) return <p className="rounded-[var(--radius-card)] border border-dashed border-line px-4 py-8 text-sm text-muted">Send a message. You will see an acknowledgement before any tool runs.</p>;
  return (
    <ol className="space-y-3" aria-live="polite" aria-label="Agent activity">
      {cards.map((card) => (
        <li key={card.id} className="rounded-[var(--radius-card)] border border-line bg-surface p-4 shadow-[var(--shadow)]">
          <CardBody card={card} onChange={onChange} cards={cards} />
        </li>
      ))}
    </ol>
  );
}

function CardBody({ card, cards, onChange }: { card: FeedCard; cards: FeedCard[]; onChange: (cards: FeedCard[]) => void }) {
  if (card.kind === "ack") return <p className="text-sm"><span className="font-medium">Acknowledged. </span>{card.text}</p>;
  if (card.kind === "steps") {
    return (
      <ol className="space-y-1 text-sm">
        {card.items.map((item) => (
          <li key={item.label} className="flex items-center gap-2">
            <span className={`h-2 w-2 rounded-full ${item.state === "done" ? "bg-emerald" : item.state === "error" ? "bg-danger" : item.state === "active" ? "bg-amber" : "bg-line"}`} aria-hidden />
            <span className={item.state === "waiting" ? "text-muted" : "text-ink"}>{item.label}</span>
            <span className="sr-only">{item.state}</span>
          </li>
        ))}
      </ol>
    );
  }
  if (card.kind === "milestone") return <p className="text-sm"><span className="font-medium">Milestone. </span>{card.text}</p>;
  if (card.kind === "approval") {
    return (
      <div>
        <p className="font-medium">{card.title}</p>
        <p className="mt-1 text-sm text-muted">{card.detail}</p>
        {card.decision === "pending" ? (
          <div className="mt-3 flex gap-2">
            <Button size="sm" onClick={() => onChange(decideApproval(cards, card.id, "allow"))}>Approve once</Button>
            <Button size="sm" variant="secondary" onClick={() => onChange(decideApproval(cards, card.id, "deny"))}>Deny</Button>
          </div>
        ) : <p className="mt-2 text-sm">{card.decision === "deny" ? "Denied. This will not run." : "Approved once. It still is not sent outside the app."}</p>}
      </div>
    );
  }
  if (card.kind === "question") {
    return (
      <div>
        <p className="font-medium">{card.prompt}</p>
        <div className="mt-3 flex flex-wrap gap-2">
          {card.options.map((option) => (
            <Button key={option} size="sm" variant={card.chosen === option ? "default" : "secondary"} onClick={() => onChange(chooseQuestion(cards, card.id, option))}>{option}</Button>
          ))}
        </div>
      </div>
    );
  }
  if (card.kind === "draft") {
    const tone = card.status === "held" ? "amber" : "neutral";
    return (
      <div>
        <div className="flex items-center justify-between gap-2">
          <p className="font-medium">{card.title}</p>
          <Badge tone={tone}>{card.status}</Badge>
        </div>
        <p className="mt-1 text-sm text-muted">{card.body}</p>
      </div>
    );
  }
  if (card.kind === "job") return <p className="text-sm"><span className="font-medium">Job. </span>{card.title} · {card.state}</p>;
  if (card.kind === "routine") return <p className="text-sm"><span className="font-medium">Routine. </span>{card.when}. {card.prompt}</p>;
  if (card.kind === "memory") return <p className="text-sm"><span className="font-medium">Noted. </span>{card.text}</p>;
  return (
    <div>
      <p className="font-medium">{card.ok ? "Verified" : "Not verified"}</p>
      <p className="mt-1 text-sm text-muted">{card.text}</p>
    </div>
  );
}
