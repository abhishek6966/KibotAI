import { subjectFromPrompt } from "@/lib/slides/outline";
import { ENGINE_THEMES, themeIdFromName, type EngineThemeId } from "@/lib/slides/engine/themes";
import { LAYOUTS, type DesignedDeck, type EngineSlide, type LayoutId } from "@/lib/slides/engine/types";

export type LocalDesignOptions = {
  prompt: string;
  count?: number;
  tone?: string;
  theme?: string;
};

const THEMATIC_ICONS = ["Sparkles", "Target", "Lightbulb", "Compass", "TrendingUp", "Search", "Users", "ShieldCheck", "ArrowRight"];
const CONTENT_LAYOUTS: LayoutId[] = ["section", "bullets", "split", "kpi", "chart", "timeline", "table"];

function stableHash(value: string) {
  let hash = 2166136261;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function promptTopic(prompt: string) {
  const stripped = prompt
    .trim()
    .replace(/^(?:build|bild|create|make|draft|generate|design|prepare)\s+(?:(?:me|us)\s+)?(?:(?:a|an)\s+)?/i, "")
    .replace(/\b(?:presentation|powerpoint|pptx?|slides?|deck|details|detailed|informative|overview|facts?)\b/gi, " ")
    .replace(/\b(?:about|on|for|covering|include|with)\b/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
  return subjectFromPrompt((stripped.split(/[:,.!?]/)[0] ?? "").trim() || stripped || prompt);
}

function initialTheme(prompt: string, requested?: string): EngineThemeId {
  if (requested && requested !== "auto") return themeIdFromName(requested);
  const text = prompt.toLowerCase();
  if (/monkey|primate|wildlife|nature|habitat/.test(text)) return "meadow";
  if (/investor|startup|venture|fundraise/.test(text)) return "signal";
  if (/quarterly|qbr|business review|finance/.test(text)) return "ledger";
  if (/health|clinic|medical|care/.test(text)) return "clinic";
  const broadThemes = Object.keys(ENGINE_THEMES).filter((theme) => !["meadow", "signal", "ledger", "clinic"].includes(theme));
  return broadThemes[stableHash(promptTopic(prompt).toLowerCase()) % broadThemes.length] as EngineThemeId;
}

function layoutSequence(prompt: string, count: number): LayoutId[] {
  const seed = stableHash(promptTopic(prompt).toLowerCase());
  const offset = seed % CONTENT_LAYOUTS.length;
  const step = seed % 2 ? 2 : 3;
  const content = Array.from(
    { length: CONTENT_LAYOUTS.length },
    (_, index) => CONTENT_LAYOUTS[(offset + index * step) % CONTENT_LAYOUTS.length],
  );
  return ["title", ...content.slice(0, count - 2), "close"];
}

function localSlide(prompt: string, topic: string, index: number, layout: LayoutId): EngineSlide {
  const isMonkey = /monkey|monkeys|primate/i.test(prompt);
  const isInvestor = /investor|startup|venture|fundraise/i.test(prompt);
  const isQbr = /quarterly|qbr|business review|finance/i.test(prompt);
  const subject = topic || "the opportunity";
  const generalContent = [
    { title: `Make ${subject} easier to understand`, bullets: ["Start with the question this audience needs answered.", "Show the subject before adding detail.", "Keep evidence and assumptions distinct."] },
    { title: `Connect ${subject} to a real need`, bullets: ["Name the friction people already recognize.", "Show who experiences it and when.", "Separate observed facts from open questions."] },
    { title: "Explain why the moment matters", bullets: ["State the change the audience can act on.", "Describe what is different now.", "Use a source for any numeric claim."] },
    { title: "Turn the insight into a clear offer", bullets: ["Make the main idea easy to repeat.", "Show how it addresses the stated need.", "Keep the scope narrow enough to deliver."] },
    { title: "Measure progress with real evidence", bullets: ["Choose measures before reporting results.", "Label missing values [placeholder].", "Record the source and date for each figure."] },
    { title: "Separate evidence from assumptions", bullets: ["Keep sourced observations visible.", "Label unknowns instead of filling the gap.", "Test the riskiest assumption next."] },
    { title: "Sequence the work into owned steps", bullets: ["Assign a clear owner to each step.", "Make dependencies visible.", "Review progress against evidence, not activity."] },
    { title: "Make the decision and evidence visible", bullets: ["Put the decision beside its evidence.", "Name the trade-off the group must accept.", "Leave unsupported values as [placeholder]."] },
    { title: `Choose the next action for ${subject}`, bullets: ["State the decision in one sentence.", "Name who moves first.", "Set the next review point."] },
  ];
  const monkeyContent = [
    { title: "Meet the many kinds of monkey", bullets: ["Monkeys are a diverse group of primates.", "Species differ in size, habitat, and social behavior.", "Use species-specific examples throughout."] },
    { title: "See how habitat shapes daily life", bullets: ["Many species live in forests, from canopy to forest floor.", "Some monkeys also adapt to woodland or grassland edges.", "Describe the region and species for each example."] },
    { title: "Compare diets across species", bullets: ["Fruit, leaves, seeds, and insects all feature in primate diets.", "Food sources shift with habitat and season.", "Avoid treating one species as a universal example."] },
    { title: "Read social behavior in context", bullets: ["Group size and structure vary by species.", "Grooming can build social bonds.", "Separate observed behavior from interpretation."] },
    { title: "Track conservation with sourced measures", bullets: ["Choose a species and region before comparing data.", "Use dated population or habitat assessments.", "Keep missing values as [placeholder]."] },
    { title: "Map habitat pressure with verified data", bullets: ["Select a region and a credible source.", "Compare only measures collected the same way.", "Keep unsupported values as [placeholder]."] },
    { title: "Plan an ethical field observation", bullets: ["Follow local wildlife and research guidance.", "Observe from a safe, respectful distance.", "Record location and observation conditions."] },
    { title: "Compare species without flattening differences", bullets: ["Name the species and geographic context.", "Distinguish diet, habitat, and behavior.", "Attach a source to each specific claim."] },
    { title: "Protect habitats while sharing knowledge", bullets: ["Support local conservation priorities.", "Share context and sources with each example.", "Choose one responsible next step."] },
  ];
  const investorContent = [
    { title: "Make the investment case clear", bullets: ["Name the customer and urgent problem.", "Show why the solution is meaningfully different.", "End with a specific decision or ask."] },
    { title: "Show the customer problem in context", bullets: ["Describe the current workaround.", "Identify who owns the pain and budget.", "Use customer evidence, not broad claims."] },
    { title: "Define a focused market entry", bullets: ["Start with a reachable customer segment.", "State the assumptions behind market sizing.", "Cite the source for each market figure."] },
    { title: "Explain how the business model works", bullets: ["Connect product value to a clear revenue path.", "Name the buyer, price logic, and delivery cost.", "Keep unvalidated assumptions visible."] },
    { title: "Set targets from defensible assumptions", bullets: ["Show baseline and timeframe.", "Mark unverified figures [placeholder].", "Tie each target to an owner and test."] },
    { title: "Track evidence before forecasting scale", bullets: ["Use comparable periods and definitions.", "Separate actuals from projections.", "Cite the source or label [placeholder]."] },
    { title: "Sequence funding into milestones", bullets: ["Connect each milestone to a learning goal.", "Name dependencies and owners.", "Show what the next funding decision enables."] },
    { title: "Make risks and mitigations explicit", bullets: ["Prioritize the assumptions that could break the plan.", "Pair each risk with an evidence-gathering test.", "Report unresolved issues directly."] },
    { title: "Make a specific investor ask", bullets: ["State the amount or support requested.", "Explain the milestones it funds.", "Name the decision and follow-up date."] },
  ];
  const qbrContent = [
    { title: "Focus the review on decisions", bullets: ["State the period and review objective.", "Separate results from commentary.", "Name the decisions needed today."] },
    { title: "Show outcomes against agreed goals", bullets: ["Use the same definitions as the plan.", "Separate completed work from impact.", "Cite the source and reporting period."] },
    { title: "Explain the drivers behind results", bullets: ["Identify the strongest positive driver.", "Name the largest variance and its cause.", "Label unresolved questions openly."] },
    { title: "Surface risks before they compound", bullets: ["Describe the risk and affected outcome.", "State likelihood only when assessed.", "Assign an owner and mitigation step."] },
    { title: "Choose measures for next-quarter health", bullets: ["Keep baseline, target, and actual distinct.", "Use [placeholder] for missing values.", "Set a review owner for every measure."] },
    { title: "Review trends with consistent data", bullets: ["Compare like periods and definitions.", "Annotate major changes in the process.", "Cite each chart's source and date."] },
    { title: "Turn priorities into an owned sequence", bullets: ["Limit priorities to the work that changes outcomes.", "Show dependencies and owners.", "Set a checkpoint for each milestone."] },
    { title: "Resolve trade-offs with shared evidence", bullets: ["Name the constraint behind each choice.", "Compare options against agreed criteria.", "Record the decision and its rationale."] },
    { title: "Commit to the next-quarter plan", bullets: ["Repeat the few agreed priorities.", "Name owners and review dates.", "Close with decisions still outstanding."] },
  ];
  const content = isMonkey ? monkeyContent : isInvestor ? investorContent : isQbr ? qbrContent : generalContent;
  const beat = content[index % content.length];
  const slide: EngineSlide = {
    id: `slide_${index + 1}`,
    layout,
    kicker: `${String(index + 1).padStart(2, "0")} / ${subject}`,
    title: beat.title.length > 75 ? `${beat.title.slice(0, 74).trimEnd()}…` : beat.title,
    bullets: beat.bullets,
    notes: `Explain the takeaway: ${beat.title}. Support it with evidence and distinguish facts from assumptions.`,
    icon: THEMATIC_ICONS[index % THEMATIC_ICONS.length],
  };
  if (layout === "kpi") {
    slide.kpis = [
      { label: "Baseline", value: "[placeholder]", note: "Add a sourced starting value." },
      { label: "Target", value: "[placeholder]", note: "Set after the goal is agreed." },
      { label: "Observed", value: "[placeholder]", note: "Update with a dated source." },
    ];
  }
  if (layout === "chart") {
    slide.chart = { labels: ["Baseline", "Target", "Observed"], values: [0, 0, 0], series: "Evidence", placeholder: true };
  }
  if (layout === "timeline") {
    slide.steps = [
      { label: "Align", text: "Confirm the outcome and decision owner." },
      { label: "Test", text: "Collect evidence and label unknowns." },
      { label: "Act", text: "Choose the next step from the findings." },
    ];
  }
  if (layout === "table") {
    slide.table = {
      headers: ["Question", "Owner", "Evidence"],
      rows: [
        ["What must be decided?", "[owner]", "[source]"],
        ["What is still unknown?", "[owner]", "[placeholder]"],
        ["What happens next?", "[owner]", "[date]"],
      ],
    };
  }
  if (layout === "split") slide.icons = ["Target", "Search", "ArrowRight"];
  return slide;
}

export function designDeckLocal(options: LocalDesignOptions): DesignedDeck {
  const topic = promptTopic(options.prompt);
  const count = Math.max(3, Math.min(12, Math.floor(options.count ?? 9)));
  const tone = options.tone?.trim() || "Professional";
  const layouts = layoutSequence(options.prompt, count);
  const slides = Array.from({ length: count }, (_, index) => localSlide(options.prompt, topic, index, layouts[index] ?? LAYOUTS[index % LAYOUTS.length]));
  return {
    title: topic.length > 75 ? `${topic.slice(0, 74).trimEnd()}…` : topic,
    theme: initialTheme(options.prompt, options.theme),
    audience: /investor|startup|fundraise/i.test(options.prompt) ? "Investors and decision-makers" : "Curious decision-makers",
    goal: /pitch|invest/i.test(options.prompt) ? "Win support for a clear next step" : `Explain ${topic} and make the next step clear`,
    tone,
    tier: "local",
    sources: [],
    slides,
  };
}

export function isNewDeckRequest(prompt: string) {
  if (/@slide-\d+/i.test(prompt)) return false;
  const text = prompt.trim().toLowerCase();
  if (!text) return false;
  const deckIntent = /\b(?:presentation|powerpoint|pptx?|slides?|deck)\b/.test(text);
  const createVerb = /\b(?:build|bild|create|make|draft|generate|design|prepare)\b/.test(text);
  const editVerb = /\b(?:edit|rewrite|update|change|fix|revise)\b/.test(text);
  return deckIntent && (createVerb || !editVerb);
}
