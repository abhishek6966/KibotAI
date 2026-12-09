export type VisualKind = "chart" | "image" | "diagram" | "artwork";

export type PlanVisual = {
  kind: VisualKind;
  caption: string;
  imagePrompt?: string;
  diagram?: string;
  chart?: { labels: string[]; values: number[]; series: string; placeholder: boolean };
};

export type PlanSlide = {
  id: string;
  purpose: string;
  title: string;
  bullets: string[];
  notes: string;
  visual: PlanVisual;
};

export type ContentPlan = {
  title: string;
  audience: string;
  goal: string;
  tone: string;
  topic: string;
  slides: PlanSlide[];
};

function hash(value: string) {
  let n = 2166136261;
  for (let i = 0; i < value.length; i += 1) {
    n ^= value.charCodeAt(i);
    n = Math.imul(n, 16777619);
  }
  return n >>> 0;
}

export function topicFromPrompt(prompt: string) {
  const stripped = prompt
    .trim()
    .replace(/^(?:build|bild|create|make|draft|generate|design|prepare)\s+(?:(?:me|us)\s+)?(?:(?:a|an)\s+)?/i, "")
    .replace(/\b(?:presentation|powerpoint|pptx?|slides?|deck|classroom)\b/gi, " ")
    .replace(/\b(?:about|on|for|covering|how|with)\b/gi, " ")
    .replace(/^(?:a|an|the)\s+/i, "")
    .replace(/\s+/g, " ")
    .trim();
  const words = stripped.split(" ").filter((word) => word.length > 2 && !/^(and|the|your|this|that|from)$/i.test(word));
  const subject = words.find((word) => /monkey|linen|harbor|investor|quarter|clinic|patient|student/i.test(word));
  const topic = subject ? subject.replace(/[.,!?]/g, "") : words.slice(0, 4).join(" ");
  return (topic || "the subject").slice(0, 80);
}

function domain(prompt: string) {
  const text = prompt.toLowerCase();
  if (/monkey|primate|wildlife|habitat/.test(text)) return "wildlife";
  if (/investor|startup|pitch|fundraise|venture/.test(text)) return "investor";
  if (/quarter|qbr|business review|ledger|finance/.test(text)) return "qbr";
  if (/clinic|health|patient|care/.test(text)) return "clinic";
  if (/class|student|lesson|teach/.test(text)) return "class";
  return "general";
}

function clip(text: string, max: number) {
  const clean = text.replace(/\s+/g, " ").trim();
  return clean.length <= max ? clean : `${clean.slice(0, max - 1).trimEnd()}…`;
}

type Beat = { purpose: string; title: string; bullets: string[]; notes: string; visual: PlanVisual };

function beatsFor(prompt: string, topic: string): Beat[] {
  const kind = domain(prompt);
  if (kind === "wildlife") {
    return [
      { purpose: "Open with the subject", title: `What makes ${topic} worth a closer look`, bullets: ["Species differ in size, habitat, and social life.", "One example cannot stand in for the whole group.", "Name the species before the claim.", "Keep observation separate from interpretation."], notes: "Ask the room which animal they picture, then say the deck will stay with specific species.", visual: { kind: "artwork", caption: "Field illustration of the subject in its habitat" } },
      { purpose: "Set the habitat", title: "Habitat decides the day", bullets: ["Forest canopy, woodland edge, and ground each support different routines.", "Food and shelter change with the season.", "A region should be named before a behavior is generalized.", "Human land use changes which places remain usable."], notes: "Point at the habitat first, then the behavior that depends on it.", visual: { kind: "image", caption: "Habitat photograph", imagePrompt: `Natural history photograph of ${topic} in a real habitat, no text, no labels` } },
      { purpose: "Compare how they live", title: "Diet and social life are not one pattern", bullets: ["Fruit, leaves, seeds, and insects show up in different mixes.", "Group size varies by species.", "Grooming can maintain bonds. It is not a universal ritual.", "State the species when you describe a behavior."], notes: "Use two species as contrast, not a single mascot.", visual: { kind: "diagram", caption: "Two-species comparison", diagram: "Left: diet and group size. Right: the same fields for a second species." } },
      { purpose: "Show evidence carefully", title: "Conservation claims need a source", bullets: ["Pick a species and a region before comparing numbers.", "Use a dated assessment, not a round percentage.", "Missing figures stay marked [placeholder].", "Say who published the assessment."], notes: "Do not invent a population trend. Offer to drop in a cited chart later.", visual: { kind: "chart", caption: "Placeholder comparison, not a measurement", chart: { labels: ["Known", "Uncertain", "Needs source"], values: [2, 2, 3], series: "[placeholder] evidence", placeholder: true } } },
      { purpose: "Close with a next step", title: "Observe without turning the animal into a prop", bullets: ["Follow local wildlife guidance.", "Keep distance and do not feed.", "Record place, time, and species.", "Share only what was actually seen."], notes: "End on the action the audience can take this week.", visual: { kind: "artwork", caption: "Quiet field-note illustration" } },
    ];
  }
  if (kind === "investor") {
    return [
      { purpose: "Name the opportunity", title: `The opening for ${topic}`, bullets: ["State who has the problem in one sentence.", "Say what they do today instead.", "Keep the market claim qualitative until a source is attached.", "The ask comes after the proof, not before it."], notes: "Open with the customer, not the product name.", visual: { kind: "artwork", caption: "Editorial mark for the company story" } },
      { purpose: "Show the friction", title: "The current path is slower than it should be", bullets: ["Name the step that wastes time.", "Say who feels that step.", "Separate a complaint you heard from a number you measured.", "One concrete scene beats a category slide."], notes: "Tell one scene from a real conversation if you have it.", visual: { kind: "diagram", caption: "Today versus the proposed path", diagram: "Three steps today, then the shorter path." } },
      { purpose: "Explain the offer", title: "What the product actually does", bullets: ["One job, stated without adjectives.", "Who operates it.", "What it refuses to do.", "How a user knows it worked."], notes: "If you only have time for one slide, it is this one.", visual: { kind: "image", caption: "Product in use", imagePrompt: `Clean product photograph suggesting ${topic}, no logos, no readable text` } },
      { purpose: "Show proof without fake metrics", title: "Proof that is allowed on this slide", bullets: ["Named customers or pilots, if they agreed to be named.", "A qualitative result you can stand behind.", "Any figure is labeled [placeholder] until it has a source.", "Say what would falsify the story."], notes: "Skip vanity metrics. Silence is better than a made-up percent.", visual: { kind: "chart", caption: "Stages, not a growth claim", chart: { labels: ["Heard", "Tried", "Stayed"], values: [3, 2, 1], series: "[placeholder] pipeline", placeholder: true } } },
      { purpose: "Make the ask", title: "The decision in the room", bullets: ["The amount or the kind of help, in words.", "What the money or time is for.", "The next proof point.", "Who owns the follow-up."], notes: "Stop talking after the ask. Let them respond.", visual: { kind: "artwork", caption: "Simple closing mark" } },
    ];
  }
  if (kind === "qbr") {
    return [
      { purpose: "Frame the quarter", title: `What this quarter was for`, bullets: [`${topic} had a stated aim. Repeat it before the results.`, "Separate outcomes from activity.", "Name the owner of the review.", "Say which numbers are still uncited."], notes: "Read the aim aloud so later slides have a ruler.", visual: { kind: "chart", caption: "Workstreams, not a score", chart: { labels: ["Done", "Moving", "Blocked"], values: [3, 2, 1], series: "[placeholder] status", placeholder: true } } },
      { purpose: "Outcomes", title: "What changed for the people we serve", bullets: ["One outcome a customer would notice.", "One outcome only the team would notice.", "What did not move.", "The source for any count."], notes: "If a metric is missing, say so and move on.", visual: { kind: "diagram", caption: "Outcome map", diagram: "Customer outcome, team outcome, and the gap." } },
      { purpose: "Risks", title: "The risks that can still change the next quarter", bullets: ["Name the risk in plain language.", "Say how you would know it is happening.", "Name the owner.", "Do not bury it under a green status."], notes: "Pick two risks. A long list is a way of not choosing.", visual: { kind: "diagram", caption: "Risk, signal, owner", diagram: "Three rows: risk, signal, owner." } },
      { purpose: "Priorities", title: "Next quarter has fewer promises", bullets: ["Three priorities, in order.", "What will not be staffed.", "The check-in date.", "The evidence you will bring back."], notes: "Cut a priority live if the room cannot staff it.", visual: { kind: "artwork", caption: "Quarter mark" } },
    ];
  }
  return [
    { purpose: "Open", title: `Start with the question about ${topic}`, bullets: ["Say who this is for.", "Say what decision the deck should change.", "Keep the first slide free of unsupported numbers.", "Preview the path in one line."], notes: "The title is the question, not the category.", visual: { kind: "artwork", caption: `Opening illustration for ${topic}` } },
    { purpose: "Context", title: "The situation people already recognize", bullets: [`Describe ${topic} the way a participant would.`, "Name the constraint.", "Name what is already working.", "Mark anything unverified."], notes: "Use their words if you have them.", visual: { kind: "image", caption: "Situational image", imagePrompt: `Documentary-style image about ${topic}, no text` } },
    { purpose: "Friction", title: "Where the current approach stalls", bullets: ["One stall is enough.", "Who feels it.", "What they do instead.", "What you are not claiming."], notes: "Stay with a scene.", visual: { kind: "diagram", caption: "Stall and workaround", diagram: "Current step, where it stalls, the workaround." } },
    { purpose: "Response", title: "The response, in one idea", bullets: ["The idea in a sentence someone can repeat.", "What it changes.", "What it leaves alone.", "How you will know it helped."], notes: "If the idea needs a footnote, it is not ready.", visual: { kind: "artwork", caption: "Idea mark" } },
    { purpose: "Evidence", title: "Evidence, with the gaps left visible", bullets: ["What has been observed.", "What is still [placeholder].", "The source you trust.", "The test you would run next."], notes: "Never fill a blank with a plausible percent.", visual: { kind: "chart", caption: "Known versus open", chart: { labels: ["Seen", "Heard", "Open"], values: [3, 2, 2], series: "[placeholder]", placeholder: true } } },
    { purpose: "Close", title: "The next action has a name on it", bullets: ["The decision.", "The owner.", "The date of the next look.", "What will be brought back."], notes: "Stop when the owner is named.", visual: { kind: "artwork", caption: "Closing mark" } },
  ];
}

export function draftContentPlan(prompt: string, options: { count?: number; tone?: string } = {}): ContentPlan {
  const topic = topicFromPrompt(prompt);
  const tone = options.tone?.trim() || "Professional";
  const wanted = Math.min(12, Math.max(4, options.count ?? 10));
  const bank = [
    ...beatsFor(prompt, topic),
    { purpose: "Example", title: `One concrete scene of ${topic}`, bullets: [`Picture one real moment involving ${topic}.`, "Name who is there and what they are trying to do.", "Say what is visible, not what we wish were true.", "Leave any missing number as [placeholder]."], notes: "Tell the scene in the present tense, then stop.", visual: { kind: "image" as const, caption: "The scene", imagePrompt: `A specific, text-free scene about ${topic}` } },
    { purpose: "Mistake", title: `The easy mistake about ${topic}`, bullets: ["Name the shortcut people take.", "Say who it misleads.", "Give the more careful version in one sentence.", "Do not invent a statistic to win the point."], notes: "Correct the mistake kindly. The audience has probably made it.", visual: { kind: "diagram" as const, caption: "Mistake and correction", diagram: "Left: the shortcut. Right: the careful version." } },
    { purpose: "Question", title: `What to ask before deciding on ${topic}`, bullets: ["What would change our mind?", "Whose experience is missing?", "Which claim still needs a source?", "What can we do this week without that number?"], notes: "Leave a silence after the last question.", visual: { kind: "artwork" as const, caption: "A quiet mark" } },
    { purpose: "Path", title: `A path through ${topic}`, bullets: ["Start with what the room already knows.", "Add one new distinction.", "Choose one action.", "Name who reports back."], notes: "Point along the path as you speak.", visual: { kind: "diagram" as const, caption: "Four steps", diagram: "Know, distinguish, act, report." } },
  ];
  const slides: PlanSlide[] = [];
  for (let index = 0; index < wanted; index += 1) {
    const beat = bank[index % bank.length];
    const salt = "";
    const bullets = beat.bullets.slice(0, 4 + (hash(`${prompt}:${index}`) % 2));
    while (bullets.length < 3) bullets.push("Leave unsupported claims marked [placeholder].");
    slides.push({
      id: `plan-${index + 1}`,
      purpose: beat.purpose,
      title: clip(`${beat.title}${salt}`, 75),
      bullets: bullets.slice(0, 6).map((bullet) => clip(bullet, 140)),
      notes: beat.notes,
      visual: beat.visual,
    });
  }
  const audience = domain(prompt) === "class" ? "Students in the room" : domain(prompt) === "investor" ? "Investors deciding whether to continue" : domain(prompt) === "qbr" ? "The operating team" : "The people who have to use this";
  return {
    title: clip(topic.replace(/^./, (c) => c.toUpperCase()), 72),
    audience,
    goal: domain(prompt) === "investor" ? "Earn a next meeting with a specific ask." : `Help the room decide what to do about ${topic}.`,
    tone,
    topic,
    slides,
  };
}

export function parseResearchedPlan(raw: string, fallback: ContentPlan): ContentPlan {
  const json = raw.match(/\{[\s\S]*\}/)?.[0];
  if (!json) return fallback;
  try {
    const parsed = parseContentPlan(JSON.parse(json));
    if (!parsed || parsed.slides.length < 6) return fallback;
    return { ...parsed, topic: parsed.topic || fallback.topic, tone: parsed.tone || fallback.tone };
  } catch {
    return fallback;
  }
}

export const RESEARCH_ASK = `Research the topic and write a presentation plan. Use only claims you can stand behind. If a number has no source, write [placeholder] instead of inventing it. Return JSON only: {"title","audience","goal","tone","topic","slides":[{"id","purpose","title","bullets":[3 to 5 sentences],"notes","visual":{"kind":"chart"|"image"|"diagram"|"artwork","caption","imagePrompt?"}}]}. Ten slides. Titles under 75 characters. Speaker notes say what to say out loud and name a source.`;

export function researchQueries(topic: string) {
  return [
    `What is established about ${topic}? Name a source or write [placeholder].`,
    `What do people often get wrong about ${topic}?`,
    `What should someone do next about ${topic}, and what is still unknown?`,
  ];
}

export function citeResearch(plan: ContentPlan, answers: string[]): ContentPlan {
  const notes = answers.map((answer) => answer.replace(/\s+/g, " ").trim()).filter((answer) => answer.length > 20);
  if (!notes.length) return plan;
  return {
    ...plan,
    slides: plan.slides.map((slide, index) => {
      const source = notes[index % notes.length].slice(0, 240);
      return { ...slide, notes: `${slide.notes} Source: ${source}`.slice(0, 600) };
    }),
  };
}

export function parseContentPlan(value: unknown): ContentPlan | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const raw = value as Record<string, unknown>;
  if (typeof raw.title !== "string" || !Array.isArray(raw.slides) || raw.slides.length < 3) return null;
  const slides: PlanSlide[] = [];
  for (const item of raw.slides) {
    if (!item || typeof item !== "object") return null;
    const slide = item as Record<string, unknown>;
    const visual = slide.visual && typeof slide.visual === "object" ? slide.visual as Record<string, unknown> : null;
    const kind = visual?.kind;
    if (kind !== "chart" && kind !== "image" && kind !== "diagram" && kind !== "artwork") return null;
    const bullets = Array.isArray(slide.bullets) ? slide.bullets.filter((b): b is string => typeof b === "string").slice(0, 6) : [];
    if (bullets.length < 3 || typeof slide.title !== "string") return null;
    slides.push({
      id: typeof slide.id === "string" ? slide.id : `plan-${slides.length + 1}`,
      purpose: typeof slide.purpose === "string" ? slide.purpose : "Slide",
      title: slide.title.slice(0, 75),
      bullets,
      notes: typeof slide.notes === "string" ? slide.notes : "",
      visual: {
        kind,
        caption: typeof visual?.caption === "string" ? visual.caption : "Visual",
        imagePrompt: typeof visual?.imagePrompt === "string" ? visual.imagePrompt : undefined,
        diagram: typeof visual?.diagram === "string" ? visual.diagram : undefined,
        chart: visual?.chart && typeof visual.chart === "object" ? visual.chart as PlanVisual["chart"] : undefined,
      },
    });
  }
  return {
    title: raw.title,
    audience: typeof raw.audience === "string" ? raw.audience : "",
    goal: typeof raw.goal === "string" ? raw.goal : "",
    tone: typeof raw.tone === "string" ? raw.tone : "Professional",
    topic: typeof raw.topic === "string" ? raw.topic : topicFromPrompt(raw.title),
    slides,
  };
}
