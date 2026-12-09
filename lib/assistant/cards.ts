export type StepState = "waiting" | "active" | "done" | "error";

export type FeedCard =
  | { id: string; kind: "ack"; text: string }
  | { id: string; kind: "steps"; items: { label: string; state: StepState }[] }
  | { id: string; kind: "milestone"; text: string }
  | { id: string; kind: "approval"; title: string; detail: string; decision: "pending" | "allow" | "deny" }
  | { id: string; kind: "question"; prompt: string; options: string[]; chosen: string | null }
  | { id: string; kind: "draft"; title: string; body: string; status: "held" | "discarded" }
  | { id: string; kind: "job"; title: string; state: string }
  | { id: string; kind: "routine"; when: string; prompt: string }
  | { id: string; kind: "memory"; text: string }
  | { id: string; kind: "verified"; ok: boolean; text: string };

const SEND = /\b(send|email|post|publish|submit|message them)\b/i;
const ASK = /\b(which|or|choose|pick one)\b/i;
const DESTROY = /\b(delete|remove|purchase|buy|pay|drop)\b/i;
const REMEMBER = /\bremember that\s+(.+)/i;
const SCHEDULE = /\b(every|schedule|each morning|cron)\b/i;
const LONG = /\b(research|build|generate|draft the deck|whole site)\b/i;

let seq = 0;
function id(prefix: string) {
  seq += 1;
  return `${prefix}-${seq}`;
}

/** Cards shown the moment the person sends a message, before any model returns. */
export function instantTurn(text: string): FeedCard[] {
  const clean = text.trim().replace(/\s+/g, " ");
  const cards: FeedCard[] = [
    { id: id("ack"), kind: "ack", text: clean ? `On it. Starting with: ${clean.slice(0, 90)}` : "On it." },
    {
      id: id("steps"),
      kind: "steps",
      items: [
        { label: "Read the request", state: "done" },
        { label: "Plan", state: "active" },
        { label: "Act", state: "waiting" },
        { label: "Verify", state: "waiting" },
      ],
    },
  ];
  if (ASK.test(clean)) {
    cards.push({
      id: id("q"),
      kind: "question",
      prompt: "Which should I use?",
      options: optionsFrom(clean),
      chosen: null,
    });
  }
  if (DESTROY.test(clean)) {
    cards.push({
      id: id("approval"),
      kind: "approval",
      title: "This would change or spend something",
      detail: clean,
      decision: "pending",
    });
  }
  if (SEND.test(clean)) {
    cards.push({
      id: id("draft"),
      kind: "draft",
      title: "Draft held",
      body: "Nothing is sent outside KibotAI until you explicitly send this draft.",
      status: "held",
    });
  }
  if (LONG.test(clean)) {
    cards.push({ id: id("job"), kind: "job", title: "Background job", state: "queued" });
  }
  if (SCHEDULE.test(clean)) {
    cards.push({ id: id("routine"), kind: "routine", when: "When you save a schedule", prompt: clean });
  }
  const memory = clean.match(REMEMBER);
  if (memory) cards.push({ id: id("memory"), kind: "memory", text: memory[1].trim() });
  return cards;
}

function optionsFrom(text: string) {
  const parts = text.split(/\bor\b/i).map((part) => part.replace(/[?.]/g, "").trim()).filter((part) => part.length > 1 && part.length < 48);
  if (parts.length >= 2) return parts.slice(0, 4);
  return ["Keep going", "Ask me first", "Save a draft"];
}

export function advanceSteps(cards: FeedCard[], stage: "plan" | "act" | "verify"): FeedCard[] {
  const order = ["Read the request", "Plan", "Act", "Verify"];
  const active = stage === "plan" ? "Plan" : stage === "act" ? "Act" : "Verify";
  return cards.map((card) => {
    if (card.kind !== "steps") return card;
    const index = order.indexOf(active);
    return {
      ...card,
      items: card.items.map((item) => {
        const at = order.indexOf(item.label);
        return { ...item, state: at < index ? "done" : at === index ? "active" : "waiting" };
      }),
    };
  });
}

export function failSteps(cards: FeedCard[]): FeedCard[] {
  return cards.map((card) => {
    if (card.kind !== "steps") return card;
    let failed = false;
    return {
      ...card,
      items: card.items.map((item) => {
        if (item.state === "done") return item;
        if (!failed) {
          failed = true;
          return { ...item, state: "error" as const };
        }
        return item;
      }),
    };
  });
}

export function withVerified(cards: FeedCard[], ok: boolean, text: string): FeedCard[] {
  const steps = advanceSteps(cards, "verify").map((card) =>
    card.kind === "steps" ? { ...card, items: card.items.map((item) => ({ ...item, state: "done" as const })) } : card,
  );
  return [...steps.filter((card) => card.kind !== "verified"), { id: id("verified"), kind: "verified", ok, text }];
}

export function decideApproval(cards: FeedCard[], idValue: string, decision: "allow" | "deny"): FeedCard[] {
  return cards.map((card) => (card.kind === "approval" && card.id === idValue ? { ...card, decision } : card));
}

export function chooseQuestion(cards: FeedCard[], idValue: string, option: string): FeedCard[] {
  return cards.map((card) => (card.kind === "question" && card.id === idValue ? { ...card, chosen: option } : card));
}
